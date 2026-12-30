using FluentValidation;
using Shift.Application.Common.Services;
using Shift.Domain.Entities;

namespace Shift.Application.Features.Staff.Create;

public class CreateStaffValidator : AbstractValidator<CreateStaffCommand>
{
    public CreateStaffValidator()
    {
        RuleFor(x => x.FullName).NotEmpty().MaximumLength(200);

        RuleFor(x => x.Email).Must(EmailText.IsValid).When(x => !string.IsNullOrWhiteSpace(x.Email)).WithMessage("E-posta geçersiz.");

        // Şifre kuralı YOK: davet modelinde şifreyi personel kendisi belirler (accept-invite).

        RuleFor(x => x.BranchIds).NotEmpty().When(x => !x.AllBranches).WithMessage("En az bir şube seçmelisin.");

        // Davetle yalnız ekip rolleri verilir: Owner (tek sahip) ve Supplier (dış) hariç.
        RuleFor(x => x.Role)
            .Must(r => r is RoleType.Manager or RoleType.AssistantManager or RoleType.Trainer or RoleType.Custom or RoleType.Staff)
            .WithMessage("Bu rol verilemez.");
        RuleFor(x => x.CustomRoleId).NotEmpty().When(x => x.Role == RoleType.Custom).WithMessage("Rolü seç.");
    }
}
