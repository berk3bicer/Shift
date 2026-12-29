using Microsoft.EntityFrameworkCore;
using Shift.Domain.Entities;
using Shift.Infrastructure.Persistence;

namespace Shift.Infrastructure.Background;

// Saklama politikasındaki söz: kartın kime verildiğine dair not, kod bir işletmeye bağlanmadıysa son değişiklikten
// 1 yıl sonra silinir. Kodun kendisi durur. Bağlandıysa not işletmeyle birlikte silinir (TenantEraser).
public class CardNoteCleanup(ShiftDbContext db)
{
    public const int KeepDays = 365;

    public async Task<int> RunAsync(DateTime utcNow, CancellationToken ct)
    {
        var limit = utcNow.AddDays(-KeepDays);
        var old = await db.CardCodes
            .Where(c => c.Note != null && c.UsedByTenantId == null && (c.UpdatedAt ?? c.CreatedAt) < limit).ToListAsync(ct);
        if (old.Count == 0) return 0;
        foreach (var c in old) c.Note = null;
        db.DeletionRecords.AddRange(old.Select(c => new DeletionRecord { Kind = DeletionKind.CardNote, PersonId = c.Id }));
        await db.SaveChangesAsync(ct);
        return old.Count;
    }
}
