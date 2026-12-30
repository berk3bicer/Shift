using MediatR;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Logging.Abstractions;
using Shift.Application.Common;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Security;
using Shift.Application.Common.Services;
using Shift.Domain.Entities;

namespace Shift.Application.Features.Auth.ForgotPassword;

// E-posta kayıtlıysa reset token üret + link gönder; değilse SESSİZCE bitir.
// İki yol da aynı cevabı verir (enumeration koruması).
public class ForgotPasswordHandler : IRequestHandler<ForgotPasswordCommand>
{
    // Reset linki 1 saat geçerli — davetten (7 gün) kısa: talep anlıktır, pencere dar olmalı.
    private static readonly TimeSpan ResetLifetime = TimeSpan.FromHours(1);

    private readonly IShiftDbContext _db;
    private readonly IEmailSender _email;
    private readonly AppUrlOptions _appUrl;
    private readonly IInvitationService _invitations;
    private readonly ILogger<ForgotPasswordHandler> _log;

    public ForgotPasswordHandler(IShiftDbContext db, IEmailSender email, AppUrlOptions appUrl,
        IInvitationService invitations, ILogger<ForgotPasswordHandler>? log = null)
    {
        _invitations = invitations;
        _log = log ?? NullLogger<ForgotPasswordHandler>.Instance;
        _db = db;
        _email = email;
        _appUrl = appUrl;
    }

    public async Task Handle(ForgotPasswordCommand request, CancellationToken ct)
    {
        var email = EmailText.Clean(request.Email);
        // Anonim uç: tenant context yok → global ara (login deseni).
        var user = await _db.Users
            .IgnoreQueryFilters()
            .FirstOrDefaultAsync(u => u.Email != null && u.Email.ToLower() == email, ct);

        if (user is null)
            return; // sessiz: cevap "varsa gönderildi"den farklılaşmaz
        if (await LinkMailLimit.ReachedAsync(_db, user.Id, ct))
            return; // yine sessiz: son gelen bağlantı hâlâ geçerli

        try
        {
            // Daveti hiç kabul etmemiş kişi şifresini davet ekranında belirler: KVKK onayı orada alınır.
            // Sıfırlama bağlantısı o onayı atlatırdı; bu yüzden daveti yeniden gönderilir.
            // Hesabını açmadan ayrılan kişiye ne davet ne sıfırlama gider.
            if (user.IsPending())
                await _invitations.SendInviteAsync(user, ct);
            else if (user.PasswordHash != "")
                await SendResetAsync(user, ct);
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            // Hata dışarı verilirse "bu e-posta kayıtlı" bilgisi sızar; kayda yazılır.
            _log.LogError(ex, "Şifre sıfırlama e-postası gönderilemedi ({UserId})", user.Id);
        }
    }

    private async Task SendResetAsync(User user, CancellationToken ct)
    {
        // Eski aktif reset token'larını iptal et: iptal edilmezse her forgot çağrısı bir
        // çalışan reset linki daha bırakır (InvitationService'teki resend deseni). Anonim uç
        // olduğundan sorgu da IgnoreQueryFilters ister — tenant filtresi altında token'lar
        // görünmez ve iptal sessizce boşa düşerdi.
        var now = DateTime.UtcNow;
        var oldResets = await _db.OneTimeTokens
            .IgnoreQueryFilters()
            .Where(t => t.UserId == user.Id && t.Purpose == TokenPurpose.PasswordReset
                        && !t.IsUsed && t.ExpiresAt > now)
            .ToListAsync(ct);
        foreach (var old in oldResets)
            old.IsUsed = true;

        var rawToken = TokenGenerator.Generate();
        _db.OneTimeTokens.Add(new OneTimeToken
        {
            // Anonim istekte interceptor damgalayamaz → tenant'ı user'dan al (LoginHandler deseni).
            TenantId = user.TenantId,
            UserId = user.Id,
            TokenHash = TokenHasher.Hash(rawToken),
            Purpose = TokenPurpose.PasswordReset,
            ExpiresAt = now.Add(ResetLifetime),
        });
        await _db.SaveChangesAsync(ct);

        var link = _appUrl.PasswordResetLink(rawToken);
        await _email.SendAsync(
            user.Email!,
            "Shiftle: şifreni yenile",
            EmailLayout.Build(
                _appUrl,
                "Şifreni yenile",
                user.FullName,
                ["Shiftle hesabın için şifre yenileme isteği aldık. Devam etmek için yeni bir şifre belirle."],
                "Yeni şifre belirle",
                link,
                "Bağlantı 1 saat geçerlidir ve bir kez kullanılır. Bunu sen istemediysen bu e-postayı dikkate alma, şifren değişmez."),
            ct);
    }
}
