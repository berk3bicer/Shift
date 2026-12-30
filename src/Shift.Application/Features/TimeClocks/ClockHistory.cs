using Shift.Application.Common.Interfaces;
using Shift.Domain.Entities;

namespace Shift.Application.Features.TimeClocks;

// Kaydın geçmişi: değişiklikle aynı SaveChanges içinde yazılır.
public static class ClockHistory
{
    public static void Add(IShiftDbContext db, ICurrentUserProvider currentUser, TimeClock record, TimeClockChangeKind kind,
        (DateTime? In, DateTime? Out) from = default, (DateTime? In, DateTime? Out) to = default, string? note = null)
        => db.TimeClockChanges.Add(new TimeClockChange
        {
            TimeClockId = record.Id,
            UserId = record.UserId,
            Kind = kind,
            ByUserId = currentUser.GetUserId(),
            FromIn = from.In,
            FromOut = from.Out,
            ToIn = to.In,
            ToOut = to.Out,
            Note = note
        });
}
