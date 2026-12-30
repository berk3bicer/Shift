using MediatR;
using Shift.Domain.Entities;

namespace Shift.Application.Features.Staff.Create;

// Mevcut işletmeye (tenant) personel DAVET eder — şifre yönetici tarafından belirlenmez:
// kullanıcı IsActive=false açılır, e-postadaki davet linkiyle şifresini kendi koyar
// (accept-invite) ve o anda aktifleşir. Spec Modül 7.2 (işe alım/davet).
public record CreateStaffCommand(
    string FullName,
    string? Email,        // boş: davet gitmez; sonra e-posta eklenir ya da kodla katılır
    RoleType Role,        // Manager / AssistantManager / Trainer / Custom / Staff (Owner/Supplier değil)
    IReadOnlyList<Guid> BranchIds,
    Guid? PositionId,
    bool AllBranches = false, // sonradan açılanlar dahil; yalnız sahip verir
    bool PayHidden = false,   // yöneticiye ücret ve bordro kapalı
    Guid? CustomRoleId = null // Role = Custom ise işletmenin kendi rolü; yalnız sahip verir
) : IRequest<CreateStaffResult>;

public record CreateStaffResult(Guid UserId);
