using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Security;
using Shift.Domain.Entities;

namespace Shift.Application.Common.Services;

// E-posta doğrulama bağlantısı (davet/şifre bağlantısıyla aynı desen: DB'de yalnız hash).
public class EmailVerificationService
{
    private static readonly TimeSpan Lifetime = TimeSpan.FromDays(3);

    private readonly IShiftDbContext _db;
    private readonly IEmailSender _email;
    private readonly AppUrlOptions _appUrl;

    public EmailVerificationService(IShiftDbContext db, IEmailSender email, AppUrlOptions appUrl)
    {
        _db = db;
        _email = email;
        _appUrl = appUrl;
    }

    public async Task SendAsync(User user, CancellationToken ct)
    {
        // Kayıt oturumsuzdur → filtresiz sorgu, TenantId açıkça.
        var now = DateTime.UtcNow;
        var old = await _db.OneTimeTokens.IgnoreQueryFilters()
            .Where(t => t.UserId == user.Id && t.Purpose == TokenPurpose.EmailVerify && !t.IsUsed && t.ExpiresAt > now)
            .ToListAsync(ct);
        foreach (var t in old) t.IsUsed = true;

        var rawToken = TokenGenerator.Generate();
        _db.OneTimeTokens.Add(new OneTimeToken
        {
            TenantId = user.TenantId,
            UserId = user.Id,
            TokenHash = TokenHasher.Hash(rawToken),
            Purpose = TokenPurpose.EmailVerify,
            ExpiresAt = now.Add(Lifetime),
        });
        await _db.SaveChangesAsync(ct);

        var link = _appUrl.EmailVerifyLink(rawToken);
        // Deneme süresi ve ekip daveti yalnız sahibi ilgilendirir.
        var owner = await _db.UserRoles.IgnoreQueryFilters()
            .AnyAsync(ur => ur.UserId == user.Id && ur.Role.Type == RoleType.Owner, ct);
        await _email.SendAsync(
            user.Email!,
            "Shiftle: e-postanı doğrula",
            EmailLayout.Build(
                _appUrl,
                "E-postanı doğrula",
                user.FullName,
                [owner
                    ? $"{Tenant.TrialDays} günlük ücretsiz denemen başladı. Ekibini davet edebilmek için e-postanı doğrula."
                    : "Şifreni unutursan bağlantı bu adrese gelir. Adresin doğru olduğunu onayla."],
                "E-postamı doğrula",
                link,
                "Bağlantı 3 gün geçerlidir ve bir kez kullanılır. Bu hesabı sen açmadıysan bu e-postayı dikkate alma."),
            ct);
    }
}
