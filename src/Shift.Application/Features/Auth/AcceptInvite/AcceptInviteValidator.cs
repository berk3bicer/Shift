using FluentValidation;
using Shift.Application.Common.Services;

namespace Shift.Application.Features.Auth.AcceptInvite;

public class AcceptInviteValidator : AbstractValidator<AcceptInviteCommand>
{
    public AcceptInviteValidator()
    {
        RuleFor(x => x.Token).NotEmpty();
        RuleFor(x => x.Password).NotEmpty().MinimumLength(PasswordRules.MinLength);
        RuleFor(x => x.Password).MaximumLength(PasswordRules.MaxLength).WithMessage(PasswordRules.TooLong);
        RuleFor(x => x.Password).Must(p => !PasswordRules.IsCommon(p)).WithMessage(PasswordRules.TooCommon);
        RuleFor(x => x.KvkkVersion).Must(KvkkText.IsCurrent).WithMessage(KvkkText.Error);
    }
}
