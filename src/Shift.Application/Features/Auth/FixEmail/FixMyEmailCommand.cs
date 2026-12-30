using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Exceptions;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;
using Shift.Domain.Entities;

namespace Shift.Application.Features.Auth.FixEmail;

// Oturumdaki kişinin henüz doğrulanmamış (yanlış yazılmış) e-postasını düzeltir.
public record FixMyEmailCommand(string Email, string Password) : IRequest;

public class FixMyEmailHandler(IShiftDbContext db, ICurrentUserProvider currentUser, EmailVerificationService verification)
    : IRequestHandler<FixMyEmailCommand>
{
    public async Task Handle(FixMyEmailCommand request, CancellationToken ct)
    {
        var id = currentUser.GetUserId();
        var user = await db.Users.FirstAsync(u => u.Id == id, ct);
        if (user.EmailVerifiedAt is not null)
            throw new InvalidOperationException("E-postan zaten doğrulandı.");
        if (!BCrypt.Net.BCrypt.Verify(request.Password ?? "", user.PasswordHash))
            throw new WrongPasswordException();
        if (!EmailText.IsValid(request.Email))
            throw new InvalidOperationException("E-posta geçersiz.");
        var email = EmailText.Clean(request.Email);
        if (user.Email is { } current && EmailText.Clean(current) == email)
            throw new InvalidOperationException("Bu zaten şimdiki adresin.");
        // Giriş e-postayı bütün işletmelerde arar.
        if (await db.Users.IgnoreQueryFilters()
                .AnyAsync(u => u.Id != user.Id && u.Email != null && u.Email.ToLower() == email, ct))
            throw new InvalidOperationException("Bu e-posta başka bir hesapta kullanılıyor.");
        await LinkMailLimit.EnsureAsync(db, user.Id, ct);

        user.Email = email;
        user.UpdatedAt = DateTime.UtcNow;
        // Eski adrese gitmiş bağlantılar yeni adresi doğrulayamasın, şifre sıfırlayamasın.
        var old = await db.OneTimeTokens
            .Where(t => t.UserId == user.Id && !t.IsUsed
                     && (t.Purpose == TokenPurpose.PasswordReset || t.Purpose == TokenPurpose.EmailVerify))
            .ToListAsync(ct);
        foreach (var t in old) t.IsUsed = true;
        // Adres ve eski bağlantılar tek seferde kaydedilir.
        await verification.SendAsync(user, ct);
    }
}
