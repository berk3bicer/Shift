using Microsoft.EntityFrameworkCore;
using Shift.Domain.Entities;
using Shift.Infrastructure.Persistence;

namespace Shift.Infrastructure.Background;

// KVKK metnindeki söz: fiyat isteyen ziyaretçinin yazdıkları en geç 6 ay içinde silinir. Payı olsun diye 180 gün.
public class PriceRequestCleanup(ShiftDbContext db)
{
    public const int KeepDays = 180;

    public async Task<int> RunAsync(DateTime utcNow, CancellationToken ct)
    {
        var limit = utcNow.AddDays(-KeepDays);
        var old = await db.PriceRequests.Where(r => r.CreatedAt < limit).ToListAsync(ct);
        if (old.Count == 0) return 0;
        db.PriceRequests.RemoveRange(old);
        db.DeletionRecords.AddRange(old.Select(r => new DeletionRecord { Kind = DeletionKind.PriceRequest, PersonId = r.Id }));
        await db.SaveChangesAsync(ct);
        return old.Count;
    }
}
