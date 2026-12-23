using MediatR;

namespace Shift.Application.Features.Staff.List;

// İşletmenin personel listesi (ekip roster'ı). Atama dropdown'ları + seed idempotency
// (e-posta → id) için. Tenant filtresi otomatik.
public record ListStaffQuery() : IRequest<IReadOnlyList<StaffDto>>;

public record StaffDto(
    Guid Id,
    string FullName,
    string Email,
    Guid? PositionId,
    string? PositionName,
    int[] Roles,        // RoleType int'leri (bir kişinin çok rolü olabilir)
    bool IsActive,
    // Davet kabul edilip şifre kurulmuş mu? Pasif + true = işten ayrılmış (yeniden açılabilir);
    // pasif + false = davet bekliyor (yeniden davet gerekir).
    bool InviteAccepted,
    // Kişiye özel saat ücreti (null = pozisyon ücreti geçerli).
    decimal? HourlyRateOverride,
    Guid[] BranchIds,   // çalıştığı/yönettiği şubeler (sahipte boş = hepsi)
    DateTime? KvkkAcceptedAt // KVKK metnini en son onayladığı an (kıdemliye gösterilmez)
);
