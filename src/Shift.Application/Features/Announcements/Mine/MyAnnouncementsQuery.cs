using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Authorization;
using Shift.Application.Common.Interfaces;
using Shift.Application.Features.Announcements.List;

namespace Shift.Application.Features.Announcements.Mine;

// Bana yönelik duyurular (personel ekranı): şubeme ya da tüm işletmeye, rolüme ya da herkese.
// Yeni → eski, en çok 50.
public record MyAnnouncementsQuery() : IRequest<IReadOnlyList<AnnouncementDto>>;

public class MyAnnouncementsHandler : IRequestHandler<MyAnnouncementsQuery, IReadOnlyList<AnnouncementDto>>
{
    private readonly IShiftDbContext _db;
    private readonly ICurrentUserProvider _currentUser;

    public MyAnnouncementsHandler(IShiftDbContext db, ICurrentUserProvider currentUser)
    {
        _db = db;
        _currentUser = currentUser;
    }

    public async Task<IReadOnlyList<AnnouncementDto>> Handle(MyAnnouncementsQuery request, CancellationToken ct)
    {
        var me = await AccessScope.LoadAsync(_db, _currentUser, ct);
        var branches = _db.UserBranches.Where(ub => ub.UserId == me.UserId).Select(ub => ub.BranchId);
        var role = me.Role;

        return await _db.Announcements
            .Where(a => (a.BranchId == null || branches.Contains(a.BranchId.Value))
                     && (a.TargetRole == null || a.TargetRole == role))
            .OrderByDescending(a => a.CreatedAt)
            .Take(50)
            .Select(a => new AnnouncementDto(
                a.Id, a.Title, a.Body, a.BranchId, (int?)a.TargetRole, a.CreatedByUserId,
                a.CreatedByUser != null ? a.CreatedByUser.FullName : null, a.CreatedAt))
            .ToListAsync(ct);
    }
}
