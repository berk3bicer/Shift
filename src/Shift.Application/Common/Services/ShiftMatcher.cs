using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Domain.Entities;

namespace Shift.Application.Common.Services;

// Bir giriş saatini kişinin DOĞRU vardiyasına bağlar (giriş ve puantaj düzeltme ortak kullanır).
public static class ShiftMatcher
{
    // Kişinin yükümlü olduğu vardiya durumları. Havuzdan alınan (Filled) da onun vardiyasıdır;
    // havuza sunulan (UpForGrabs) ise biri alana kadar hâlâ onundur.
    public static readonly ShiftStatus[] Assigned =
        { ShiftStatus.Published, ShiftStatus.UpForGrabs, ShiftStatus.Filled };

    // Süren vardiyanın sonuna gelip sıradaki vardiyasına bu kadar kala giren kişi, sıradaki için gelmiştir.
    private static readonly TimeSpan EarlyArrival = TimeSpan.FromHours(1);

    // Bitmiş vardiya asla eşleşmez (akşam girişi sabah vardiyasına bağlanmasın).
    // IsReturn: bu vardiyaya daha önce giriş yapılmış (mola dönüşü) → geç sayılmaz.
    public static async Task<(Shift.Domain.Entities.Shift? Shift, bool IsReturn)> FindAsync(
        IShiftDbContext db, Guid userId, Guid branchId, DateTime at, Guid? excludeClockId, CancellationToken ct)
    {
        var windowEnd = at.AddHours(12);
        var candidates = await db.Shifts
            .Where(s => s.UserId == userId && s.BranchId == branchId
                     && Assigned.Contains(s.Status)
                     && s.EndTime > at && s.StartTime <= windowEnd)
            .OrderBy(s => s.StartTime)
            .ToListAsync(ct);

        var current = candidates.LastOrDefault(s => s.StartTime <= at);
        var next = candidates.FirstOrDefault(s => s.StartTime > at);
        var match = current ?? next;
        if (current is not null && next is not null
            && next.StartTime - at <= EarlyArrival && next.StartTime - at < at - current.StartTime)
            match = next;
        if (match is null) return (null, false);

        var isReturn = await db.TimeClocks.AnyAsync(t => t.UserId == userId && t.ShiftId == match.Id
            && t.Id != excludeClockId && t.CheckInTime < at, ct);
        return (match, isReturn);
    }
}
