using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Domain.Common;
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

    // ── Günlük iş bildirimi kime gider (tek yer; ReminderSweep de buradan sorar) ──
    //   1. Şubede o işe bakan, aktif, kişinin kendisi olmayan müdürler.
    //   2. Sahip baştan almaz; "Günlük işleri ben de yürütüyorum" dediyse her zaman eklenir.
    //   3. Müdür yoksa sahip(ler): iş ortada kalmaz. Aralarından seçen varsa yalnız o.
    //   (İzindeki müdür bugün yok sayılır: LeaveQuiet.)
    //   4. Giriş-çıkış-molada, karar verecek başka müdürü olmayan müdür için sahibe gidilmez (SelfRunAsync).
    // tenantId: oturumsuz süpürme bütün işletmelerde çalışır, işletmeyi açıkça verir.

    // Müdür: şubede yönetici ya da özel rolünde o izin açık olan, aktif kişi.
    public static IQueryable<Guid> Managers(IShiftDbContext db, IReadOnlyCollection<Guid> branchIds, Permission permission, Guid? tenantId = null)
    {
        var byRole = ManagerRoleCovers(permission);
        return Scoped(db.UserBranches, tenantId).Where(ub => branchIds.Contains(ub.BranchId) && ub.User.IsActive
                && ((byRole && db.UserRoles.Any(ur => ur.UserId == ub.UserId && ur.Role.Type == RoleType.Manager))
                    || (ub.User.CustomRole != null && (ub.User.CustomRole.Permissions & permission) != 0)))
            .Select(ub => ub.UserId).Distinct();
    }

    // Hazır Yönetici rolünde olmayan izinde (belgeler) yöneticiye haber gitmez. None: yalnız yöneticiler sorulur.
    private static bool ManagerRoleCovers(Permission permission)
        => permission == Permission.None || (Permissions.Of(RoleType.Manager) & permission) != 0;

    private static IQueryable<T> Scoped<T>(IQueryable<T> set, Guid? tenantId) where T : class, ITenantEntity
        => tenantId is { } t ? set.IgnoreQueryFilters().Where(x => x.TenantId == t) : set;

    // 2. ve 3. madde.
    private static async Task<List<Guid>> WithOwnersAsync(IShiftDbContext db, List<Guid> managers,
        IReadOnlyCollection<Guid> excluded, Guid? tenantId, CancellationToken ct)
    {
        var owners = await Scoped(db.UserRoles, tenantId).Where(ur => ur.Role.Type == RoleType.Owner && ur.User.IsActive)
            .Select(ur => new { ur.UserId, ur.User.RunsDailyWork }).ToListAsync(ct);
        var chosen = owners.Where(o => o.RunsDailyWork).Select(o => o.UserId).ToList();
        if (chosen.Count == 0 && managers.Count == 0) chosen = owners.Select(o => o.UserId).ToList();
        return managers.Concat(chosen).Distinct().Where(id => !excluded.Contains(id)).ToList();
    }

    // Bir şubeyle ilgili olayın alıcıları (karar beklemeyen haberler ve süpürme).
    public static async Task<List<Guid>> RecipientsAsync(IShiftDbContext db, Guid branchId, Permission permission,
        Guid? excludeUserId, CancellationToken ct, Guid? tenantId = null)
    {
        Guid[] excluded = excludeUserId is { } x ? [x] : [];
        var managers = await Managers(db, [branchId], permission, tenantId).ToListAsync(ct);
        return await WithOwnersAsync(db, await LeaveQuiet.AtWorkAsync(db, managers.Except(excluded).ToList(), ct), excluded, tenantId, ct);
    }

    // Bu kişiler için KARAR VEREBİLECEK müdürler. Kural AccessScope.SubordinateIds ile aynıdır: yönetici,
    // eğitmen ve sahibe bağlı özel rol için yalnız sahipler; yöneticiye bağlı özel rol için şube yöneticileri
    // (özel roldekiler birbirine karar veremez).
    private static async Task<List<Guid>> DecidersAsync(IShiftDbContext db, IReadOnlyCollection<Guid> branchIds,
        Guid[] requesterIds, Permission permission, CancellationToken ct)
    {
        var ownersOnly = await db.UserRoles.AnyAsync(ur => requesterIds.Contains(ur.UserId)
            && (ur.Role.Type == RoleType.Owner || ur.Role.Type == RoleType.Manager || ur.Role.Type == RoleType.Trainer
                || (ur.Role.Type == RoleType.Custom && !(ur.User.CustomRole != null && ur.User.CustomRole.UnderManager))), ct);
        if (ownersOnly) return [];
        var managersOnly = await db.Users.AnyAsync(u => requesterIds.Contains(u.Id) && u.CustomRoleId != null, ct);
        if (managersOnly && !ManagerRoleCovers(permission)) return [];
        var ids = await Managers(db, branchIds, managersOnly ? Permission.None : permission).ToListAsync(ct);
        return ids.Where(id => !requesterIds.Contains(id)).ToList();
    }

    // 4. madde: giriş-çıkışı düzeltebilen müdür, ona karar verecek başka müdür yok ve günlük işi yürüten sahip de yok.
    public static async Task<bool> SelfRunAsync(IShiftDbContext db, IReadOnlyCollection<Guid> branchIds, Guid userId, CancellationToken ct)
        => await db.Users.AnyAsync(u => u.Id == userId
                && (db.UserRoles.Any(ur => ur.UserId == u.Id && ur.Role.Type == RoleType.Manager)
                    || (u.CustomRole != null && (u.CustomRole.Permissions & Permission.ClockFix) != 0)), ct)
            && (await DecidersAsync(db, branchIds, [userId], Permission.ClockFix, ct)).Count == 0
            && !await db.UserRoles.AnyAsync(ur => ur.Role.Type == RoleType.Owner && ur.UserId != userId
                && ur.User.IsActive && ur.User.RunsDailyWork, ct);

    // Bir talebe karar verebilecek kişiler; talep edenler hariç.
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
        var clock = type is NotificationType.ClockRequested or NotificationType.BreakRequested or NotificationType.LateLeft;
        if (clock && requesterIds is [var only] && await SelfRunAsync(db, branchIds, only, ct)) return;
        var managers = await LeaveQuiet.AtWorkAsync(db, await DecidersAsync(db, branchIds, requesterIds, permission, ct), ct);
        foreach (var id in await WithOwnersAsync(db, managers, requesterIds, null, ct))
            Add(db, id, type, message, relatedId, branchId: branchId);
    }

    // Şubede o işe bakanlar (bir şubeyle ilgili olaylar).
    public static async Task AddToManagersAsync(IShiftDbContext db, Guid branchId, Guid? excludeUserId, Permission permission,
        NotificationType type, string message, Guid? relatedId, CancellationToken ct)
    {
        foreach (var id in await RecipientsAsync(db, branchId, permission, excludeUserId, ct))
            Add(db, id, type, message, relatedId, branchId: branchId);
    }
}
