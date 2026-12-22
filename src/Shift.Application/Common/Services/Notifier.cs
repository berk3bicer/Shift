using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Domain.Entities;

namespace Shift.Application.Common.Services;

// Bildirim üretimi tek yerde. SaveChanges çağıran handler'a aittir (olay + bildirim aynı
// işlemde atomik). Telefon/tarayıcı sesi ve push, kayıt oluşunca istemci tarafında tetiklenir.
public static class Notifier
{
    public static void Add(IShiftDbContext db, Guid userId, NotificationType type,
        string message, Guid? relatedId = null, Guid? tenantId = null)
    {
        var n = new Notification
        {
            UserId = userId, Type = type, Message = message,
            RelatedEntityId = relatedId, IsRead = false
        };
        if (tenantId.HasValue) n.TenantId = tenantId.Value; // oturumsuz akışlar (davet kabulü) için
        db.Notifications.Add(n);
    }

    // Bir talebe KARAR VEREBİLECEK kişiler: şube yöneticileri + sahipler, talep edenler hariç.
    // Talep edenlerden biri yönetici/sahipse yalnız sahipler (eşit seviye onaylayamaz, spec 3.1).
    public static async Task AddToApproversAsync(IShiftDbContext db, IReadOnlyCollection<Guid> branchIds,
        Guid[] requesterIds, NotificationType type, string message, Guid? relatedId, CancellationToken ct)
    {
        var ownersOnly = await db.UserRoles.AnyAsync(ur => requesterIds.Contains(ur.UserId)
            && (ur.Role.Type == RoleType.Owner || ur.Role.Type == RoleType.Manager), ct);
        var ids = await db.UserRoles.Where(ur => ur.Role.Type == RoleType.Owner)
            .Select(ur => ur.UserId).ToListAsync(ct);
        if (!ownersOnly)
            ids.AddRange(await db.UserBranches.Where(ub => branchIds.Contains(ub.BranchId))
                .Join(db.UserRoles, ub => ub.UserId, ur => ur.UserId, (ub, ur) => new { ub.UserId, ur.Role.Type })
                .Where(x => x.Type == RoleType.Manager).Select(x => x.UserId).ToListAsync(ct));
        foreach (var id in ids.Distinct().Where(id => !requesterIds.Contains(id)))
            Add(db, id, type, message, relatedId);
    }

    // Şube yöneticileri + sahipler (bir şubeyle ilgili olaylar).
    public static async Task AddToManagersAsync(IShiftDbContext db, Guid branchId, Guid? excludeUserId,
        NotificationType type, string message, Guid? relatedId, CancellationToken ct)
    {
        var managers = await db.UserBranches.Where(ub => ub.BranchId == branchId)
            .Join(db.UserRoles, ub => ub.UserId, ur => ur.UserId, (ub, ur) => new { ub.UserId, ur.Role.Type })
            .Where(x => x.Type == RoleType.Manager).Select(x => x.UserId).ToListAsync(ct);
        var owners = await db.UserRoles.Where(ur => ur.Role.Type == RoleType.Owner)
            .Select(ur => ur.UserId).ToListAsync(ct);
        foreach (var id in managers.Union(owners).Distinct().Where(id => id != excludeUserId))
            Add(db, id, type, message, relatedId);
    }

    // Kişinin şubelerinin yöneticileri + sahipler (şubesiz olaylar: müsaitlik vb.).
    public static async Task AddToManagersOfUserAsync(IShiftDbContext db, Guid userId, Guid? excludeUserId,
        NotificationType type, string message, Guid? relatedId, CancellationToken ct)
    {
        var branchIds = await db.UserBranches.Where(ub => ub.UserId == userId)
            .Select(ub => ub.BranchId).ToListAsync(ct);
        var managers = await db.UserBranches.Where(ub => branchIds.Contains(ub.BranchId))
            .Join(db.UserRoles, ub => ub.UserId, ur => ur.UserId, (ub, ur) => new { ub.UserId, ur.Role.Type })
            .Where(x => x.Type == RoleType.Manager).Select(x => x.UserId).ToListAsync(ct);
        var owners = await db.UserRoles.Where(ur => ur.Role.Type == RoleType.Owner)
            .Select(ur => ur.UserId).ToListAsync(ct);
        foreach (var id in managers.Union(owners).Distinct().Where(id => id != excludeUserId))
            Add(db, id, type, message, relatedId);
    }
}
