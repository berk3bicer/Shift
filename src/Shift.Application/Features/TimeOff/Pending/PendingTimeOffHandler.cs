using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Authorization;
using Shift.Application.Common.Interfaces;
using Shift.Application.Features.TimeOff.List;
using Shift.Domain.Entities;

namespace Shift.Application.Features.TimeOff.Pending;

public class PendingTimeOffHandler
    : IRequestHandler<PendingTimeOffQuery, IReadOnlyList<TimeOffListItem>>
{
    private readonly IShiftDbContext _db;
    private readonly ICurrentUserProvider _currentUser;

    public PendingTimeOffHandler(IShiftDbContext db, ICurrentUserProvider currentUser)
    {
        _db = db;
        _currentUser = currentUser;
    }

    public async Task<IReadOnlyList<TimeOffListItem>> Handle(
        PendingTimeOffQuery request, CancellationToken ct)
    {
        var me = await AccessScope.LoadAsync(_db, _currentUser, ct);
        var subordinates = me.SubordinateIds(_db);
        // Karar verebileceği kişilerin bekleyen talepleri. Onay kuyruğu mantığı:
        // en eski talep en üstte (FIFO) → bekleyen en uzun süredir önce işlensin.
        var items = await _db.TimeOffRequests
            .Where(t => t.Status == TimeOffStatus.Pending && subordinates.Contains(t.UserId))
            .OrderBy(t => t.CreatedAt)
            .Select(t => new TimeOffListItem(
                t.Id,
                t.UserId,
                t.User.FullName,
                t.StartDate,
                t.EndDate,
                t.Type,
                t.Reason,
                t.Status,
                t.DecidedByUserId,
                t.DecisionNote,
                t.CreatedAt,
                t.DeductedDays))
            .ToListAsync(ct);

        return items;
    }
}