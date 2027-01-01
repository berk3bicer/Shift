using FluentValidation;
using Shift.Application.Common.Services;

namespace Shift.Application.Features.Auth.ResetPassword;

public class ResetPasswordValidator : AbstractValidator<ResetPasswordCommand>
{
    public ResetPasswordValidator()
    {
        RuleFor(x => x.Token).NotEmpty();
        RuleFor(x => x.NewPassword).NotEmpty().MinimumLength(PasswordRules.MinLength);
        RuleFor(x => x.NewPassword).MaximumLength(PasswordRules.MaxLength).WithMessage(PasswordRules.TooLong);
        RuleFor(x => x.NewPassword).Must(p => !PasswordRules.IsCommon(p)).WithMessage(PasswordRules.TooCommon);
    }
}
