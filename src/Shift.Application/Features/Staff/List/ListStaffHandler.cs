using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Authorization;
using Shift.Application.Common.Interfaces;
using Shift.Domain.Entities;

namespace Shift.Application.Features.Staff.List;

public class ListStaffHandler : IRequestHandler<ListStaffQuery, IReadOnlyList<StaffDto>>
{
    private readonly IShiftDbContext _db;
    private readonly ICurrentUserProvider _currentUser;

    public ListStaffHandler(IShiftDbContext db, ICurrentUserProvider currentUser)
    {
        _db = db;
        _currentUser = currentUser;
    }

    public async Task<IReadOnlyList<StaffDto>> Handle(ListStaffQuery request, CancellationToken ct)
    {
        var me = await AccessScope.LoadAsync(_db, _currentUser, ct);
        var visible = me.VisibleUserIds(_db);
        var pay = me.PayUserIds(_db); // başka yöneticinin ve eğitmenin ücretini yalnız sahip görür
        var seesPay = me.SeesPay;
        var isOwner = me.IsOwner;
        var manages = me.Can(Permission.Team); // ekibi yönetmeyen onay kaydını görmez
        var decidable = me.SubordinateIds(_db);
        // Tenant filtresi otomatik; yönetici ve kıdemli yalnız kendi şubesindekileri görür. Rolleri UserRoles→Roles üzerinden topla (çok rol olabilir).
        return await _db.Users
            .Where(u => visible.Contains(u.Id))
            .OrderBy(u => u.FullName)
            .Select(u => new StaffDto(
                u.Id,
                u.FullName,
                u.Email,
                u.PositionId,
                u.Position != null ? u.Position.Name : null,
                _db.UserRoles
                    .Where(ur => ur.UserId == u.Id)
                    .Join(_db.Roles, ur => ur.RoleId, r => r.Id, (ur, r) => (int)r.Type)
                    .ToArray(),
                u.IsActive,
                u.PasswordHash != string.Empty || u.ErasedAt != null,
                seesPay && pay.Contains(u.Id) ? u.HourlyRateOverride : null,
                _db.UserBranches.Where(ub => ub.UserId == u.Id).Select(ub => ub.BranchId).ToArray(),
                manages ? _db.ConsentRecords.Where(c => c.UserId == u.Id).Max(c => (DateTime?)c.CreatedAt) : null,
                u.ErasedAt,
                u.AllBranches,
                isOwner && u.PayHidden,
                u.CustomRoleId,
                u.CustomRole != null ? u.CustomRole.Name : null,
                decidable.Contains(u.Id)))
            .ToListAsync(ct);
    }
}
