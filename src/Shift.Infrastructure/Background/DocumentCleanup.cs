using Microsoft.EntityFrameworkCore;
using Shift.Infrastructure.Persistence;
using Shift.Infrastructure.Storage;

namespace Shift.Infrastructure.Background;

// Kaydı olmayan belge dosyalarını siler (yarım kalan yükleme, silinirken diskten gidemeyen dosya).
// Önce veritabanına sorulur: ulaşılamazsa sorgu hata verir ve hiçbir şey silinmez.
public class DocumentCleanup(ShiftDbContext db, EncryptedDocumentStore files)
{
    public static readonly TimeSpan Keep = TimeSpan.FromDays(1);

    public async Task<int> RunAsync(DateTime utcNow, CancellationToken ct)
    {
        var removed = 0;
        foreach (var keys in files.KeysOlderThan(utcNow - Keep).ToList().Chunk(500))
        {
            var known = await db.DocumentFiles.IgnoreQueryFilters().Where(f => keys.Contains(f.StorageKey)).Select(f => f.StorageKey).ToListAsync(ct);
            foreach (var key in keys.Except(known))
            {
                await files.DeleteAsync(key, ct);
                removed++;
            }
        }
        return removed;
    }
}
