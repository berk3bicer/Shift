using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Authorization;
using Shift.Application.Common.Interfaces;
using Shift.Application.Features.TimeOff.List;
using Shift.Domain.Entities;

namespace Shift.Application.Features.TimeOff.Approved;

// Ana sayfa: verilen günlere denk gelen onaylı izinler (yöneticinin kendi kapsamındaki kişiler).
// WithClosed: İzinler sayfası reddedilen ve iptal edilenleri de gösterir.
public record ApprovedTimeOffQuery(DateOnly From, DateOnly To, bool WithClosed = false) : IRequest<IReadOnlyList<TimeOffListItem>>;

public class ApprovedTimeOffHandler(IShiftDbContext db, ICurrentUserProvider currentUser)
    : IRequestHandler<ApprovedTimeOffQuery, IReadOnlyList<TimeOffListItem>>
{
    public async Task<IReadOnlyList<TimeOffListItem>> Handle(ApprovedTimeOffQuery request, CancellationToken ct)
    {
        var me = await AccessScope.LoadAsync(db, currentUser, ct);
        var subordinates = me.SubordinateIds(db);
        return await db.TimeOffRequests
            .Where(t => (t.Status == TimeOffStatus.Approved || (request.WithClosed && t.Status != TimeOffStatus.Pending)) && t.StartDate <= request.To && t.EndDate >= request.From
                     && subordinates.Contains(t.UserId))
            .OrderBy(t => t.StartDate).ThenBy(t => t.User.FullName)
            .Select(t => new TimeOffListItem(t.Id, t.UserId, t.User.FullName, t.StartDate, t.EndDate, t.Type, t.Reason,
                t.Status, t.DecidedByUserId, t.DecisionNote, t.CreatedAt, t.DeductedDays))
            .ToListAsync(ct);
    }
}
