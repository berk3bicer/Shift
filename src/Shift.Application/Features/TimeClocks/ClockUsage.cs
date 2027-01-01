using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;

namespace Shift.Application.Features.TimeClocks;

// "Giriş yapmadı" yalnız puantajı kullanan şubede söylenir: o güne kadarki son 30 günde bir giriş kaydı varsa.
// Günü kapat, gün özeti (Ana Sayfa) ve Puantaj süzgeci aynı kuralı kullanır (panel: lib/timeclock-view.ts).
internal static class ClockUsage
{
    public const int Days = 30;

    public static Task<bool> UsedAsync(IShiftDbContext db, Guid branchId, DateOnly date, CancellationToken ct)
    {
        var day = date.ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc);
        var since = day.AddDays(-Days);
        var until = day.AddDays(2); // gece yarısını geçen vardiyanın girişi ertesi güne düşer
        return db.TimeClocks.AnyAsync(t => t.BranchId == branchId && t.CheckInTime >= since && t.CheckInTime < until, ct);
    }
}
