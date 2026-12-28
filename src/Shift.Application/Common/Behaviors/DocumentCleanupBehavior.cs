using MediatR;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;

namespace Shift.Application.Common.Behaviors;

// İşletme kilidinin (transaction) DIŞINDA durur: önce veritabanı kalıcılaşır, sonra dosya silinir.
// Kayıt başarısızsa bu istekte yazılan dosya silinir. Burada silinemeyeni yetim temizliği alır.
public class DocumentCleanupBehavior<TRequest, TResponse> : IPipelineBehavior<TRequest, TResponse>
    where TRequest : notnull
{
    private readonly DocumentTrash _trash;
    private readonly IServiceProvider _services;
    private readonly ILogger<DocumentCleanupBehavior<TRequest, TResponse>> _log;

    public DocumentCleanupBehavior(DocumentTrash trash, IServiceProvider services, ILogger<DocumentCleanupBehavior<TRequest, TResponse>> log)
    {
        _trash = trash;
        _services = services;
        _log = log;
    }

    public async Task<TResponse> Handle(TRequest request, RequestHandlerDelegate<TResponse> next, CancellationToken ct)
    {
        TResponse result;
        try
        {
            result = await next();
        }
        catch
        {
            if (_trash.Written.Count > 0) await DeleteAsync(await UnreferencedAsync(_trash.Written.ToList()));
            _trash.Written.Clear();
            _trash.Obsolete.Clear();
            throw;
        }
        await DeleteAsync(_trash.Obsolete.ToList());
        _trash.Written.Clear();
        _trash.Obsolete.Clear();
        return result;
    }

    // Kayıt yine de kalıcılaşmış olabilir (onay cevabı kaybolduysa): kaydı olan dosya silinmez.
    private async Task<List<string>> UnreferencedAsync(List<string> keys)
    {
        try
        {
            var db = (IShiftDbContext)_services.GetService(typeof(IShiftDbContext))!;
            var known = await db.DocumentFiles.IgnoreQueryFilters().Where(f => keys.Contains(f.StorageKey))
                .Select(f => f.StorageKey).ToListAsync();
            return keys.Except(known).ToList();
        }
        catch (Exception ex)
        {
            _log.LogWarning(ex, "Yazılan belge dosyası denetlenemedi; yetim temizliğine kaldı.");
            return [];
        }
    }

    private async Task DeleteAsync(List<string> keys)
    {
        if (keys.Count == 0) return;
        var store = (IDocumentStore)_services.GetService(typeof(IDocumentStore))!;
        foreach (var key in keys)
        {
            try { await store.DeleteAsync(key, CancellationToken.None); }
            catch (Exception ex) { _log.LogError(ex, "Belge dosyası silinemedi: {Key}", key); }
        }
    }
}
