using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Domain.Entities;

namespace Shift.Application.Common.Authorization;

// İsteği yapanın yetki kapsamı (spec 3.1): sahip tüm şubeler, diğerleri atandığı şube(ler).
// Rol token'dan değil DB'den okunur; rol değişikliği ve pasifleştirme anında geçerli olur.
public sealed class AccessScope
{
    public Guid UserId { get; }
    public RoleType Role { get; }          // birden fazla rol varsa en yetkilisi
    public List<Guid> BranchIds { get; }   // sahip için kullanılmaz (hepsi)

    private AccessScope(Guid userId, RoleType role, List<Guid> branchIds)
    {
        UserId = userId;
        Role = role;
        BranchIds = branchIds;
    }

    public bool IsOwner => Role == RoleType.Owner;
    public bool HasBranch(Guid branchId) => IsOwner || BranchIds.Contains(branchId);

    /// Ortak kayıtları (bütün şubelerin listesi gibi) değiştirebilir mi: sahip ya da açık her şubeye bakan kişi.
    public async Task<bool> CoversAllAsync(IShiftDbContext db, CancellationToken ct)
    {
        var mine = BranchIds;
        return IsOwner || !await db.Branches.AnyAsync(b => b.IsActive && !mine.Contains(b.Id), ct);
    }

    // RoleType sırası yetki sırasıdır: Owner(0) > Manager > AssistantManager > Staff > Supplier.
    public bool AtLeast(RoleType role) => Role <= role;

    public static async Task<AccessScope> LoadAsync(
        IShiftDbContext db, ICurrentUserProvider currentUser, CancellationToken ct)
    {
        var id = currentUser.GetUserId() ?? throw new UnauthorizedAccessException("Oturum bulunamadı.");
        if (!await db.Users.AnyAsync(u => u.Id == id && u.IsActive, ct))
            throw new UnauthorizedAccessException("Oturum bulunamadı.");
        var roles = await db.UserRoles.Where(ur => ur.UserId == id).Select(ur => ur.Role.Type).ToListAsync(ct);
        var branches = await db.UserBranches.Where(ub => ub.UserId == id).Select(ub => ub.BranchId).ToListAsync(ct);
        return new AccessScope(id, roles.Count == 0 ? RoleType.Supplier : roles.Min(), branches);
    }

    // Görebildiği kişiler: kendisi + ortak şubesi olanlar (sahip: herkes).
    public IQueryable<Guid> VisibleUserIds(IShiftDbContext db)
    {
        if (IsOwner) return db.Users.Select(u => u.Id);
        var me = UserId;
        var mine = BranchIds;
        return db.Users
            .Where(u => u.Id == me || db.UserBranches.Any(ub => ub.UserId == u.Id && mine.Contains(ub.BranchId)))
            .Select(u => u.Id);
    }

    // Taleplerine karar verebildiği kişiler. Aynı seviyedekiler birbirini onaylayamaz (spec 3.1):
    // yönetici yalnız kendi şubesindeki kıdemli ve personele, sahip herkese karar verir.
    public IQueryable<Guid> SubordinateIds(IShiftDbContext db)
    {
        if (IsOwner) return db.Users.Select(u => u.Id);
        var me = UserId;
        var mine = BranchIds;
        var role = Role;
        return db.Users
            .Where(u => u.Id != me
                     && db.UserBranches.Any(ub => ub.UserId == u.Id && mine.Contains(ub.BranchId))
                     && !db.UserRoles.Any(ur => ur.UserId == u.Id && ur.Role.Type <= role))
            .Select(u => u.Id);
    }
}
