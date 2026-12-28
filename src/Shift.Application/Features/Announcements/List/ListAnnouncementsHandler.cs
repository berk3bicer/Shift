using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Authorization;
using Shift.Application.Common.Interfaces;

namespace Shift.Application.Features.Announcements.List;

public class ListAnnouncementsHandler
    : IRequestHandler<ListAnnouncementsQuery, IReadOnlyList<AnnouncementDto>>
{
    private readonly IShiftDbContext _db;
    private readonly ICurrentUserProvider _currentUser;

    public ListAnnouncementsHandler(IShiftDbContext db, ICurrentUserProvider currentUser)
    {
        _db = db;
        _currentUser = currentUser;
    }

    public async Task<IReadOnlyList<AnnouncementDto>> Handle(
        ListAnnouncementsQuery request, CancellationToken ct)
    {
        var query = _db.Announcements.AsQueryable();

        if (request.BranchId is { } branchId)
            query = query.Where(a => a.BranchId == branchId);
        if (request.TargetRole is { } role)
            query = query.Where(a => (int?)a.TargetRole == role);

        var me = await AccessScope.LoadAsync(_db, _currentUser, ct);
        return await query.OrderByDescending(a => a.CreatedAt).ToDtos(me).ToListAsync(ct);
    }
}
