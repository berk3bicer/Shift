using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Domain.Entities;

namespace Shift.Application.Common.Services;

// Bildirim üretimi tek yerde. SaveChanges çağıran handler'a aittir (olay + bildirim aynı
// işlemde atomik). Telefon/tarayıcı sesi ve push, kayıt oluşunca istemci tarafında tetiklenir.
public static class Notifier
{
    public static void Add(IShiftDbContext db, Guid userId, NotificationType type,
        string message, Guid? relatedId = null, Guid? tenantId = null, Guid? branchId = null)
    {
        var n = new Notification
        {
            UserId = userId, Type = type, Message = message,
            RelatedEntityId = relatedId, BranchId = branchId, IsRead = false
        };
        if (tenantId.HasValue) n.TenantId = tenantId.Value; // oturumsuz akışlar (davet kabulü) için
        db.Notifications.Add(n);
    }

    // Şubelerde bu işe bakanlar: yöneticiler ve özel rolünde izni açık olanlar (sahip ayrıca eklenir).
    public static IQueryable<Guid> Holders(IShiftDbContext db, IReadOnlyCollection<Guid> branchIds, Permission permission)
        => db.UserBranches.Where(ub => branchIds.Contains(ub.BranchId)
                && (db.UserRoles.Any(ur => ur.UserId == ub.UserId && ur.Role.Type == RoleType.Manager)
                    || (ub.User.CustomRole != null && (ub.User.CustomRole.Permissions & permission) != 0)))
            .Select(ub => ub.UserId).Distinct();

    private static Task<List<Guid>> OwnersAsync(IShiftDbContext db, CancellationToken ct)
        => db.UserRoles.Where(ur => ur.Role.Type == RoleType.Owner).Select(ur => ur.UserId).ToListAsync(ct);

    // Bir talebe KARAR VEREBİLECEK kişiler: şubede o işe bakanlar + sahipler, talep edenler hariç.
    // Kural AccessScope.SubordinateIds ile aynıdır: yönetici, eğitmen ve sahibe bağlı özel rol için yalnız sahipler;
    // yöneticiye bağlı özel rol için şube yöneticileri (özel roldekiler birbirine karar veremez).
    // Talep tek şubede geçiyorsa (giriş, vardiya) bildirim o şubeyi taşır.
    public static Task AddToApproversAsync(IShiftDbContext db, Guid branchId,
        Guid[] requesterIds, Permission permission, NotificationType type, string message, Guid? relatedId, CancellationToken ct)
        => AddToApproversAsync(db, [branchId], branchId, requesterIds, permission, type, message, relatedId, ct);

    // Talep kişinin kendisiyle ilgiliyse (izin, müsaitlik) çalıştığı bütün şubelerin yöneticileri bakar.
    public static Task AddToApproversAsync(IShiftDbContext db, IReadOnlyCollection<Guid> branchIds,
        Guid[] requesterIds, Permission permission, NotificationType type, string message, Guid? relatedId, CancellationToken ct)
        => AddToApproversAsync(db, branchIds, null, requesterIds, permission, type, message, relatedId, ct);

    private static async Task AddToApproversAsync(IShiftDbContext db, IReadOnlyCollection<Guid> branchIds, Guid? branchId,
        Guid[] requesterIds, Permission permission, NotificationType type, string message, Guid? relatedId, CancellationToken ct)
    {
        var ownersOnly = await db.UserRoles.AnyAsync(ur => requesterIds.Contains(ur.UserId)
            && (ur.Role.Type == RoleType.Owner || ur.Role.Type == RoleType.Manager || ur.Role.Type == RoleType.Trainer
                || (ur.Role.Type == RoleType.Custom && !(ur.User.CustomRole != null && ur.User.CustomRole.UnderManager))), ct);
        var managersOnly = await db.Users.AnyAsync(u => requesterIds.Contains(u.Id) && u.CustomRoleId != null, ct);
        var ids = await OwnersAsync(db, ct);
        if (!ownersOnly)
            ids.AddRange(await Holders(db, branchIds, managersOnly ? Permission.None : permission).ToListAsync(ct));
        foreach (var id in ids.Distinct().Where(id => !requesterIds.Contains(id)))
            Add(db, id, type, message, relatedId, branchId: branchId);
    }

    // Şubede o işe bakanlar + sahipler (bir şubeyle ilgili olaylar).
    public static async Task AddToManagersAsync(IShiftDbContext db, Guid branchId, Guid? excludeUserId, Permission permission,
        NotificationType type, string message, Guid? relatedId, CancellationToken ct)
    {
        var ids = await OwnersAsync(db, ct);
        ids.AddRange(await Holders(db, [branchId], permission).ToListAsync(ct));
        foreach (var id in ids.Distinct().Where(id => id != excludeUserId))
            Add(db, id, type, message, relatedId, branchId: branchId);
    }
}
