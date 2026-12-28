using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata;
using Microsoft.Extensions.Logging;
using Shift.Application.Common.Interfaces;
using Shift.Domain.Common;
using Shift.Domain.Entities;

namespace Shift.Infrastructure.Persistence;

// Bir işletmeyi bütün kayıtları ve fotoğraf ve belge dosyalarıyla siler (kurucunun yönetim ekranı). Geri alınamaz.
// Tablo listesi elle tutulmaz, modelden çıkar: yeni bir ITenantEntity eklenince o da silinir.
public class TenantEraser
{
    private readonly ShiftDbContext _db;
    private readonly IFileStorage _files;
    private readonly ILogger<TenantEraser> _log;

    private readonly IDocumentStore _documents;

    public TenantEraser(ShiftDbContext db, IFileStorage files, IDocumentStore documents, ILogger<TenantEraser> log)
    {
        _documents = documents;
        _db = db;
        _files = files;
        _log = log;
    }

    public async Task DeleteAsync(Guid tenantId, string? typedName, CancellationToken ct)
    {
        await using var tx = await _db.Database.BeginTransactionAsync(ct);
        // TenantLock ile aynı kilit: süren bir değişiklik bitmeden silme başlamaz.
        await _db.Database.ExecuteSqlAsync($"SET LOCAL lock_timeout = '10s'", ct);
        await _db.Database.ExecuteSqlAsync($"SELECT pg_advisory_xact_lock(hashtextextended({tenantId.ToString()}, 0))", ct);

        var tenant = await _db.Tenants.AsNoTracking().FirstOrDefaultAsync(t => t.Id == tenantId, ct)
            ?? throw new KeyNotFoundException("İşletme bulunamadı.");
        if (tenant.IsActive)
            throw new InvalidOperationException("Önce işletmeyi askıya al, sonra sil.");
        if (typedName?.Trim() != tenant.Name.Trim())
            throw new InvalidOperationException("Yazdığın ad işletmenin adıyla aynı değil.");

        var photos = await _db.Attachments.IgnoreQueryFilters().Where(a => a.TenantId == tenantId).Select(a => a.StorageKey).ToListAsync(ct);
        var documents = await _db.DocumentFiles.IgnoreQueryFilters().Where(f => f.TenantId == tenantId).Select(f => f.StorageKey).ToListAsync(ct);
        foreach (var table in Tables(_db.Model))
        {
            // Tablo adı modelden gelir, dışarıdan değil; değer yine parametredir.
            var sql = $"DELETE FROM \"{table}\" WHERE \"TenantId\" = {{0}}";
            await _db.Database.ExecuteSqlRawAsync(sql, [tenantId], ct);
        }
        // Kod kullanılmış kalır ama notunda işletmenin ya da kişinin adı yazıyor olabilir.
        await _db.CardCodes.Where(c => c.UsedByTenantId == tenantId).ExecuteUpdateAsync(s => s.SetProperty(c => c.Note, (string?)null), ct);
        await _db.Tenants.Where(t => t.Id == tenantId).ExecuteDeleteAsync(ct);
        _db.DeletionRecords.Add(new DeletionRecord { Kind = DeletionKind.Business, TenantId = tenantId });
        await _db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);

        // Kayıtlar gitti; dosya silinemezse iş geri dönmez, anahtar elle silinsin diye günlüğe düşer.
        foreach (var key in photos)
        {
            try { await _files.DeleteAsync(key, CancellationToken.None); }
            catch (Exception ex) { _log.LogError(ex, "Silinen işletmenin dosyası silinemedi: {Key}", key); }
        }
        foreach (var key in documents)
        {
            try { await _documents.DeleteAsync(key, CancellationToken.None); }
            catch (Exception ex) { _log.LogError(ex, "Silinen işletmenin belge dosyası silinemedi: {Key}", key); }
        }
        _log.LogInformation("İşletme silindi: {TenantId}, {Photos} dosya.", tenantId, photos.Count + documents.Count);
    }

    // İşletme tabloları, bağlı olan önce: bir satır silinirken onu gösteren satır kalmamış olur.
    public static List<string> Tables(IModel model)
    {
        var order = new List<string>();
        var seen = new HashSet<IEntityType>();
        void Visit(IEntityType type)
        {
            if (!seen.Add(type)) return;
            foreach (var fk in type.GetReferencingForeignKeys())
                if (fk.DeleteBehavior != DeleteBehavior.SetNull) Visit(fk.DeclaringEntityType);
            if (typeof(ITenantEntity).IsAssignableFrom(type.ClrType)) order.Add(type.GetTableName()!);
        }
        foreach (var type in model.GetEntityTypes()) Visit(type);
        return order;
    }
}
