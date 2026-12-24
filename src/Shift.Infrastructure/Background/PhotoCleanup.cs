using Microsoft.EntityFrameworkCore;
using Shift.Infrastructure.Persistence;
using Shift.Infrastructure.Storage;

namespace Shift.Infrastructure.Background;

// Yüklenmiş ama hiçbir kayda bağlanmamış fotoğrafları siler (yükleme yarıda kaldı ya da bağlanmadan
// bırakıldı). Kaydı olmadığı için kimse göremez, işletme silinirken de bulunamaz: hem yer kaplar hem kişisel veridir.
public class PhotoCleanup(ShiftDbContext db, LocalFileStorage files)
{
    public static readonly TimeSpan Keep = TimeSpan.FromDays(7);

    public async Task<int> RunAsync(DateTime utcNow, CancellationToken ct)
    {
        var removed = 0;
        foreach (var keys in files.KeysOlderThan(utcNow - Keep).ToList().Chunk(500))
        {
            var known = await db.Attachments.IgnoreQueryFilters().Where(a => keys.Contains(a.StorageKey)).Select(a => a.StorageKey).ToListAsync(ct);
            foreach (var key in keys.Except(known))
            {
                await files.DeleteAsync(key, ct);
                removed++;
            }
        }
        return removed;
    }
}
