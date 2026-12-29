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

    /// Açabildiği işler: hazır rolde sabittir, işletmenin kendi rolünde sahibin seçtikleridir.
    public Permission Permissions { get; }
    public string? CustomRoleName { get; }

    /// Yöneticiler ve sahibin "yalnız ben karar veririm" dediği roller: işine şube yöneticisi bakmaz.
    public bool UnderOwner { get; }

    private AccessScope(Guid userId, RoleType role, List<Guid> branchIds, bool payHidden, CustomRole? custom)
    {
        Permissions = role == RoleType.Custom ? custom?.Permissions ?? Permission.None : Shift.Domain.Entities.Permissions.Of(role);
        if (role == RoleType.Manager && payHidden) Permissions &= ~Permission.Pay;
        if (PilotMode.Enabled) Permissions &= ~(Permission.Pay | Permission.Tips | Permission.Documents);   // pilotta sahipte de kapalı
        CustomRoleName = role == RoleType.Custom ? custom?.Name : null;
        UnderOwner = role is RoleType.Owner or RoleType.Manager || (role == RoleType.Custom && custom is { UnderManager: false });
        UserId = userId;
        Role = role;
        BranchIds = branchIds;
    }

    public bool IsOwner => Role == RoleType.Owner;

    /// Verilen izinlerden en az biri açık mı?
    public bool Can(Permission any) => (Permissions & any) != 0;

    /// Ücret, maliyet ve bordroyu görür. Saatler buna bağlı değildir.
    public bool SeesPay => Can(Permission.Pay);
    public bool HasBranch(Guid branchId) => IsOwner || BranchIds.Contains(branchId);

    /// Ortak kayıtları (bütün şubelerin listesi gibi) değiştirebilir mi: sahip ya da açık her şubeye bakan kişi.
    public async Task<bool> CoversAllAsync(IShiftDbContext db, CancellationToken ct)
    {
        var mine = BranchIds;
        return IsOwner || !await db.Branches.AnyAsync(b => b.IsActive && !mine.Contains(b.Id), ct);
    }

    // Yetki sırası: Owner > Manager > AssistantManager > Trainer > Custom > Staff > Supplier.
    public bool AtLeast(RoleType role) => Role.Rank() <= role.Rank();
    public bool IsTrainer => Role == RoleType.Trainer;

    public static async Task<AccessScope> LoadAsync(
        IShiftDbContext db, ICurrentUserProvider currentUser, CancellationToken ct)
    {
        var id = currentUser.GetUserId() ?? throw new UnauthorizedAccessException("Oturum bulunamadı.");
        var user = await db.Users.Where(u => u.Id == id && u.IsActive).Select(u => new { u.PayHidden, u.CustomRole }).FirstOrDefaultAsync(ct)
            ?? throw new UnauthorizedAccessException("Oturum bulunamadı.");
        var roles = await db.UserRoles.Where(ur => ur.UserId == id).Select(ur => ur.Role.Type).ToListAsync(ct);
        var branches = await db.UserBranches.Where(ub => ub.UserId == id).Select(ub => ub.BranchId).ToListAsync(ct);
        return new AccessScope(id, roles.Count == 0 ? RoleType.Supplier : roles.MinBy(r => r.Rank()), branches, user.PayHidden, user.CustomRole);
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
    // Eğitmen şubeler arası çalışır, tek şubenin yöneticisine değil sahibe bağlıdır.
    // Özel roldekine yalnız yönetici karar verir (sahip öyle seçtiyse); özel roldekiler birbirine veremez.
    public IQueryable<Guid> SubordinateIds(IShiftDbContext db)
    {
        if (IsOwner) return db.Users.Select(u => u.Id);
        var me = UserId;
        var mine = BranchIds;
        var above = Enum.GetValues<RoleType>().Where(r => r is RoleType.Owner or RoleType.Manager or RoleType.Trainer
            || (Role != RoleType.Custom && r != RoleType.Custom && r.Rank() <= Role.Rank())).ToList();
        var manages = Role == RoleType.Manager;
        return db.Users
            .Where(u => u.Id != me
                     && db.UserBranches.Any(ub => ub.UserId == u.Id && mine.Contains(ub.BranchId))
                     && (u.CustomRoleId == null || (manages && u.CustomRole!.UnderManager))
                     && !db.UserRoles.Any(ur => ur.UserId == u.Id && above.Contains(ur.Role.Type)))
            .Select(u => u.Id);
    }

    // Saatini görebildiği kişiler: kendisi ve karar verdiği kişiler (sahip: herkes). Tutar için ayrıca SeesPay gerekir.
    public IQueryable<Guid> PayUserIds(IShiftDbContext db)
    {
        var me = UserId;
        var team = SubordinateIds(db);
        return db.Users.Where(u => u.Id == me || team.Contains(u.Id)).Select(u => u.Id);
    }

    // İşi öğrettiği ve onayladığı kişiler. Eğitmen, gittiği şubelerde yönetici dışındaki herkesi eğitir.
    public IQueryable<Guid> TraineeIds(IShiftDbContext db)
    {
        if (!IsTrainer) return SubordinateIds(db);
        var me = UserId;
        var mine = BranchIds;
        return db.Users
            .Where(u => u.Id != me
                     && db.UserBranches.Any(ub => ub.UserId == u.Id && mine.Contains(ub.BranchId))
                     && !db.UserRoles.Any(ur => ur.UserId == u.Id && (ur.Role.Type <= RoleType.Manager || ur.Role.Type == RoleType.Trainer)))
            .Select(u => u.Id);
    }
}
