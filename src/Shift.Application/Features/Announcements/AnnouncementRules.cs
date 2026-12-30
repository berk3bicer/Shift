using Shift.Application.Common.Authorization;
using Shift.Application.Features.Announcements.List;
using Shift.Domain.Entities;

namespace Shift.Application.Features.Announcements;

public static class AnnouncementRules
{
    // Düzenleme/silme: şubesinde yazan kişi ya da yönetici; bütün şubelere açık duyuruda yalnız sahip.
    public static bool CanEdit(AccessScope me, Guid? branchId, Guid? authorId)
        => me.Can(Permission.Announcements) && (me.IsOwner || branchId is { } b && me.HasBranch(b)
            && (me.Role == RoleType.Manager || authorId == me.UserId));

    // Üç okuma ucunun ortak satırı.
    public static IQueryable<AnnouncementDto> ToDtos(this IQueryable<Announcement> query, AccessScope me)
    {
        var (id, owner, manager, writes) = (me.UserId, me.IsOwner, me.Role == RoleType.Manager, me.Can(Permission.Announcements));
        var mine = me.BranchIds;
        return query.Select(a => new AnnouncementDto(
            a.Id, a.Title, a.Body, a.BranchId, (int?)a.TargetRole, a.CreatedByUserId,
            a.CreatedByUser != null ? a.CreatedByUser.FullName : null, a.CreatedAt, a.UpdatedAt,
            writes && (owner || a.BranchId != null && mine.Contains(a.BranchId.Value) && (manager || a.CreatedByUserId == id)),
            a.WorkDay, writes ? a.Recipients.Count : 0, writes ? a.Recipients.Count(r => r.ReadAt != null) : 0,
            a.Recipients.Any(r => r.UserId == id && r.ReadAt == null)));
    }
}
