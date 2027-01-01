using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Exceptions;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Security;
using Shift.Application.Common.Services;
using Shift.Domain.Entities;

namespace Shift.Application.Features.Auth.ChangePassword;

// Oturumdaki kişi şifresini değiştirir; diğer cihazlardaki oturumları kapanır. RefreshToken bu cihazınkidir.
public record ChangePasswordCommand(string CurrentPassword, string NewPassword, string? RefreshToken) : IRequest;

public class ChangePasswordValidator : AbstractValidator<ChangePasswordCommand>
{
    public ChangePasswordValidator()
    {
        RuleFor(x => x.CurrentPassword).NotEmpty().WithMessage("Şimdiki şifreni yaz.");
        RuleFor(x => x.NewPassword).NotEmpty().MinimumLength(PasswordRules.MinLength)
            .WithMessage($"Şifre en az {PasswordRules.MinLength} karakter olmalı.");
        RuleFor(x => x.NewPassword).MaximumLength(PasswordRules.MaxLength).WithMessage(PasswordRules.TooLong);
        RuleFor(x => x.NewPassword).Must(p => !PasswordRules.IsCommon(p)).WithMessage(PasswordRules.TooCommon);
        RuleFor(x => x.NewPassword).NotEqual(x => x.CurrentPassword).WithMessage("Yeni şifre şimdikinden farklı olmalı.");
    }
}

public class ChangePasswordHandler(IShiftDbContext db, ICurrentUserProvider currentUser) : IRequestHandler<ChangePasswordCommand>
{
    public async Task Handle(ChangePasswordCommand request, CancellationToken ct)
    {
        var id = currentUser.GetUserId();
        var user = await db.Users.FirstAsync(u => u.Id == id, ct);
        if (!BCrypt.Net.BCrypt.Verify(request.CurrentPassword, user.PasswordHash))
            throw new WrongPasswordException();

        user.PasswordHash = BCrypt.Net.BCrypt.HashPassword(request.NewPassword);
        user.UpdatedAt = DateTime.UtcNow;

        var hash = string.IsNullOrEmpty(request.RefreshToken) ? null : TokenHasher.Hash(request.RefreshToken);
        var current = await db.RefreshTokens.FirstOrDefaultAsync(t => t.UserId == id && t.TokenHash == hash, ct);
        var sessions = await db.RefreshTokens
            .Where(t => t.UserId == id && (!t.IsRevoked || t.RotatedAt != null))
            .ToListAsync(ct);
        foreach (var session in sessions)
            if (current is null || (session.Id != current.Id && (current.FamilyId is null || session.FamilyId != current.FamilyId)))
                session.Revoke();

        // Eski şifreyle istenmiş sıfırlama bağlantısı artık çalışmasın.
        var links = await db.OneTimeTokens
            .Where(t => t.UserId == id && !t.IsUsed && t.Purpose == TokenPurpose.PasswordReset)
            .ToListAsync(ct);
        foreach (var link in links) link.IsUsed = true;

        // Kaybolan telefona bildirim gitmeye devam etmesin; bu cihaz aboneliğini panelden yeniden yazar.
        db.PushSubscriptions.RemoveRange(await db.PushSubscriptions.Where(p => p.UserId == id).ToListAsync(ct));

        await db.SaveChangesAsync(ct);
    }
}
