using MediatR;

namespace Shift.Application.Features.Staff.List;

// İşletmenin personel listesi (ekip roster'ı). Atama dropdown'ları + seed idempotency
// (e-posta → id) için. Tenant filtresi otomatik.
public record ListStaffQuery() : IRequest<IReadOnlyList<StaffDto>>;

public record StaffDto(
    Guid Id,
    string FullName,
    string? Email,
    Guid? PositionId,
    string? PositionName,
    int[] Roles,        // RoleType int'leri (bir kişinin çok rolü olabilir)
    bool IsActive,
    // Hesabını açmış ya da ayrılmış mı? Pasif + true = işten ayrılmış (yeniden açılabilir);
    // pasif + false = hesabı açılmamış (davet ya da kod gerekir).
    bool InviteAccepted,
    // Kişiye özel saat ücreti (null = pozisyon ücreti geçerli).
    decimal? HourlyRateOverride,
    Guid[] BranchIds,   // çalıştığı/yönettiği şubeler (sahipte boş = hepsi)
    DateTime? KvkkAcceptedAt, // KVKK metnini en son onayladığı an (kıdemliye gösterilmez)
    DateTime? ErasedAt, // bilgileri silindi; satır yalnız eski vardiya ve saatlerin sahibi olarak durur
    bool AllBranches, // bütün şubelere bakar, sonradan açılanlar dahil
    bool PayHidden, // yöneticiye ücret ve bordro kapalı; yalnız sahip görür
    Guid? CustomRoleId, // işletmenin kendi rolü (Roles = [6] iken)
    string? CustomRoleName,
    bool CanDecide, // isteyen bu kişinin talebine karar verebilir, hesabını yönetebilir (AccessScope.SubordinateIds)
    StaffOpenListDto? OpenList = null // süren işe giriş / çıkış listesi
);

public record StaffOpenListDto(Shift.Domain.Entities.StaffListKind Kind, int Done, int Total);
