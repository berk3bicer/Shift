using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Domain.Entities;

namespace Shift.Application.Common.Services;

// Vardiya el değiştirirken (havuz, takas) alan kişinin o saatlerde engeli var mı?
// Onaylı izin engeller. Müsaitlik kaydı engellemez, yöneticinin onayına uyarı olarak düşer.
public static class PersonAvailability
{
    // Gece yarısını aşan vardiya iki güne değer; tam 00:00'da biten ertesi güne değmez.
    public static Task<bool> OnLeaveAsync(IShiftDbContext db, Guid userId, DateTime start, DateTime end, CancellationToken ct)
    {
        var first = DateOnly.FromDateTime(start);
        var last = DateOnly.FromDateTime(end.AddTicks(-1));
        return db.TimeOffRequests.AnyAsync(t => t.UserId == userId && t.Status == TimeOffStatus.Approved
            && t.StartDate <= last && t.EndDate >= first, ct);
    }

    public static async Task<bool> UnavailableAsync(IShiftDbContext db, Guid userId, DateTime start, DateTime end, CancellationToken ct)
        => (await db.Availabilities.Where(a => a.UserId == userId && a.Status == AvailabilityStatus.Approved).ToListAsync(ct))
            .Any(a => a.Blocks(start, end));

    public static Task<bool> HasOtherShiftAsync(IShiftDbContext db, Guid userId, Guid shiftId, DateTime start, DateTime end, CancellationToken ct)
        => db.Shifts.AnyAsync(s => s.UserId == userId && s.Id != shiftId && s.StartTime < end && s.EndTime > start, ct);
}
