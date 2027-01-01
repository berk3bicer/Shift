using FluentValidation;
using Shift.Application.Common.Services;
using Shift.Domain.Entities;

namespace Shift.Application.Features.Auth.Register;

public class RegisterValidator : AbstractValidator<RegisterCommand>
{
    public RegisterValidator()
    {
        RuleFor(x => x.BusinessName).NotEmpty().MaximumLength(150);
        RuleFor(x => x.BusinessType).Must(t => Enum.IsDefined((BusinessType)t)).WithMessage("İşletmenin alanını seç.");
        RuleFor(x => x.FullName).NotEmpty().MaximumLength(150);
        RuleFor(x => x.Email).NotEmpty().Must(EmailText.IsValid).WithMessage("E-posta geçersiz.");
        RuleFor(x => x.Password).NotEmpty().MinimumLength(PasswordRules.MinLength);
        RuleFor(x => x.Password).MaximumLength(PasswordRules.MaxLength).WithMessage(PasswordRules.TooLong);
        RuleFor(x => x.Password).Must(p => !PasswordRules.IsCommon(p)).WithMessage(PasswordRules.TooCommon);
        RuleFor(x => x.KvkkVersion).Must(KvkkText.IsCurrent).WithMessage(KvkkText.Error);
        RuleFor(x => x.TermsAccepted).Equal(true).WithMessage(KvkkText.TermsError);
        RuleFor(x => x.Phone).Must(PhoneNumbers.IsValid).WithMessage(PhoneNumbers.Error);
    }
}