using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Authorization;
using Shift.Application.Common.Interfaces;
using Shift.Application.Features.Staff.Detail;
using Shift.Application.Features.Staff.Lists;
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
        => await RowsAsync(await AccessScope.LoadAsync(_db, _currentUser, ct), null, ct);

    internal async Task<List<StaffDto>> RowsAsync(AccessScope me, Guid? only, CancellationToken ct)
    {
        var visible = me.VisibleUserIds(_db);
        var pay = me.PayUserIds(_db); // başka yöneticinin ve eğitmenin ücretini yalnız sahip görür
        var seesPay = me.SeesPay;
        var isOwner = me.IsOwner;
        var manages = me.Can(Permission.Team); // ekibi yönetmeyen onay kaydını görmez
        var decidable = me.SubordinateIds(_db);
        // Tenant filtresi otomatik; yönetici ve kıdemli yalnız kendi şubesindekileri görür. Rolleri UserRoles→Roles üzerinden topla (çok rol olabilir).
        var rows = await _db.Users
            .Where(u => visible.Contains(u.Id) && (only == null || u.Id == only))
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
                u.PasswordHash != string.Empty || u.ErasedAt != null || u.DeactivatedAt != null,
                seesPay && pay.Contains(u.Id) ? u.HourlyRateOverride : null,
                _db.UserBranches.Where(ub => ub.UserId == u.Id).Select(ub => ub.BranchId).ToArray(),
                manages ? _db.ConsentRecords.Where(c => c.UserId == u.Id).Max(c => (DateTime?)c.CreatedAt) : null,
                u.ErasedAt,
                u.AllBranches,
                isOwner && u.PayHidden,
                u.CustomRoleId,
                u.CustomRole != null ? u.CustomRole.Name : null,
                decidable.Contains(u.Id),
                null))
            .ToListAsync(ct);
        return await WithOpenListsAsync(me, rows, ct);
    }

    // Süren giriş / çıkış listesinin ilerlemesi; yalnız ekibi yönetene ve karar verebildiği kişiler için.
    private async Task<List<StaffDto>> WithOpenListsAsync(AccessScope me, List<StaffDto> rows, CancellationToken ct)
    {
        if (!me.Can(Permission.Team)) return rows;
        var ids = rows.Where(r => r.CanDecide && r.Id != me.UserId).Select(r => r.Id).ToList();
        var lists = await _db.StaffLists.Where(l => ids.Contains(l.UserId) && l.ClosedAt == null).Include(l => l.Steps)
            .AsNoTracking().ToListAsync(ct);
        if (lists.Count == 0) return rows;
        var auto = await StaffListRules.AutoStepsAsync(_db, me, lists.Select(l => l.UserId).Distinct().ToList(), ct);
        var open = lists.GroupBy(l => l.UserId).ToDictionary(g => g.Key, g =>
        {
            var list = g.OrderByDescending(l => l.Kind).First();
            var extra = auto[g.Key](list);
            return new StaffOpenListDto(list.Kind,
                list.Steps.Count(s => s.DoneAt != null) + extra.Count(s => s.Done), list.Steps.Count + extra.Count);
        });
        return rows.Select(r => open.TryGetValue(r.Id, out var l) ? r with { OpenList = l } : r).ToList();
    }
}
