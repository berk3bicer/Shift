using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;

namespace Shift.Application.Features.Staff.SetEmail;

// Hesabı açılmamış kişinin e-postasını yazar ya da düzeltir ve daveti yollar.
public record SetStaffEmailCommand(Guid UserId, string Email) : IRequest;

public class SetStaffEmailValidator : AbstractValidator<SetStaffEmailCommand>
{
    public SetStaffEmailValidator()
        => RuleFor(x => x.Email).Must(EmailText.IsValid).WithMessage("E-posta geçersiz.");
}

public class SetStaffEmailHandler(IShiftDbContext db, IInvitationService invites) : IRequestHandler<SetStaffEmailCommand>
{
    public async Task Handle(SetStaffEmailCommand request, CancellationToken ct)
    {
        var user = await PendingStaff.FindAsync(db, request.UserId, ct);
        var email = EmailText.Clean(request.Email);
        // Giriş e-postayı bütün işletmelerde arar.
        if (await db.Users.IgnoreQueryFilters()
                .AnyAsync(u => u.Id != user.Id && u.Email != null && u.Email.ToLower() == email, ct))
            throw new InvalidOperationException("Bu e-posta zaten kayıtlı.");
        await LinkMailLimit.EnsureAsync(db, user.Id, ct);

        user.Email = email;
        user.UpdatedAt = DateTime.UtcNow;
        // Eski davet bağlantısı burada ölür, adresle birlikte tek seferde kaydedilir.
        await invites.SendInviteAsync(user, ct);
    }
}
