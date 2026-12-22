using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Authorization;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;
using Shift.Domain.Entities;

namespace Shift.Application.Features.Availabilities.Pending;

// Yöneticinin onay kuyruğu: karar verebileceği kişilerin bekleyen müsaitlik talepleri.
// ConflictCount: o saatlere denk gelen, planlanmış ilerideki vardiya sayısı (karar verirken görünsün).
public record PendingAvailabilitiesQuery() : IRequest<IReadOnlyList<PendingAvailabilityDto>>;

public record PendingAvailabilityDto(
    Guid Id, Guid UserId, string UserFullName, int DayOfWeek,
    TimeOnly StartTime, TimeOnly EndTime, string? Reason, int ConflictCount);

public class PendingAvailabilitiesHandler
    : IRequestHandler<PendingAvailabilitiesQuery, IReadOnlyList<PendingAvailabilityDto>>
{
    private readonly IShiftDbContext _db;
    private readonly ICurrentUserProvider _currentUser;

    public PendingAvailabilitiesHandler(IShiftDbContext db, ICurrentUserProvider currentUser)
    {
        _db = db;
        _currentUser = currentUser;
    }

    public async Task<IReadOnlyList<PendingAvailabilityDto>> Handle(
        PendingAvailabilitiesQuery request, CancellationToken ct)
    {
        var me = await AccessScope.LoadAsync(_db, _currentUser, ct);
        var subordinates = me.SubordinateIds(_db);
        var items = await _db.Availabilities.Include(a => a.User)
            .Where(a => a.Status == AvailabilityStatus.Pending && subordinates.Contains(a.UserId))
            .OrderBy(a => a.CreatedAt).ThenBy(a => a.DayOfWeek)
            .ToListAsync(ct);

        var userIds = items.Select(a => a.UserId).Distinct().ToList();
        var now = BusinessTime.Now();
        var shifts = await _db.Shifts
            .Where(s => s.UserId != null && userIds.Contains(s.UserId.Value) && s.StartTime > now)
            .Select(s => new { s.UserId, s.StartTime, s.EndTime })
            .ToListAsync(ct);

        return items.Select(a => new PendingAvailabilityDto(
            a.Id, a.UserId, a.User.FullName, (int)a.DayOfWeek, a.StartTime, a.EndTime, a.Reason,
            shifts.Count(s => s.UserId == a.UserId && a.Blocks(s.StartTime, s.EndTime)))).ToList();
    }
}
