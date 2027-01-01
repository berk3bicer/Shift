using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Logging.Abstractions;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Security;
using Shift.Domain.Entities;

namespace Shift.Application.Common.Services;

// Davet token'ı üret + hash'le + kaydet + e-posta gönder (RefreshToken deseni:
// ham token yalnız e-postadaki linkte yaşar, DB'ye hash'i gider).
// Handler'ın bekleyen ekleri (yeni User + rol + şube) buradaki SaveChanges'te
// token'la birlikte yazılır → CreateStaff atomikliği korunur.
public class InvitationService : IInvitationService
{
    // Davet linki 7 gün geçerli — makul işe-alım penceresi, sonsuz açık kapı değil.
    private static readonly TimeSpan InviteLifetime = TimeSpan.FromDays(7);
    // Yüz yüze kod: ekranda okutulur, kısa yaşar.
    private static readonly TimeSpan CodeLifetime = TimeSpan.FromMinutes(15);

    private readonly IShiftDbContext _db;
    private readonly IEmailSender _email;
    private readonly AppUrlOptions _appUrl;
    private readonly ILogger<InvitationService> _log;

    public InvitationService(IShiftDbContext db, IEmailSender email, AppUrlOptions appUrl, ILogger<InvitationService>? log = null)
    {
        _log = log ?? NullLogger<InvitationService>.Instance;
        _db = db;
        _email = email;
        _appUrl = appUrl;
    }

    public async Task SendInviteAsync(User user, CancellationToken ct)
    {
        await LinkMailLimit.EnsureInvitesAsync(_db, user, 1, ct);
        var token = (await AddTokenAsync(user, TokenPurpose.Invite, InviteLifetime, ct)).Raw;
        await _db.SaveChangesAsync(ct);
        // E-posta kayıttan SONRA: gönderim patlarsa kayıt durur, davet yeniden gönderilebilir.
        await MailAsync(user, token, await TenantNameAsync(user, ct), ct);
    }

    public async Task<IReadOnlySet<Guid>> SendInvitesAsync(IReadOnlyList<User> users, CancellationToken ct)
    {
        if (users.Count > 0) await LinkMailLimit.EnsureInvitesAsync(_db, users[0], users.Count, ct);
        var tokens = new List<string>();
        foreach (var user in users) tokens.Add((await AddTokenAsync(user, TokenPurpose.Invite, InviteLifetime, ct)).Raw);
        await _db.SaveChangesAsync(ct);

        var failed = new HashSet<Guid>();
        if (users.Count == 0) return failed;
        var tenantName = await TenantNameAsync(users[0], ct);
        for (var i = 0; i < users.Count; i++)
        {
            try { await MailAsync(users[i], tokens[i], tenantName, ct); }
            catch (Exception ex) when (ex is not OperationCanceledException)
            {
                _log.LogWarning("Davet e-postası gönderilemedi ({UserId}): {Error}", users[i].Id, ex.Message);
                failed.Add(users[i].Id);
            }
        }
        return failed;
    }

    public async Task<(string Url, DateTime ExpiresAt)> CreateCodeAsync(User user, CancellationToken ct)
    {
        var (raw, expiresAt) = await AddTokenAsync(user, TokenPurpose.InviteCode, CodeLifetime, ct);
        await _db.SaveChangesAsync(ct);
        return (_appUrl.InviteLink(raw), expiresAt);
    }

    private async Task<(string Raw, DateTime ExpiresAt)> AddTokenAsync(User user, TokenPurpose purpose, TimeSpan lifetime, CancellationToken ct)
    {
        // Aynı türden eski aktif token'ları iptal et: token doğrulama hash üzerinden tek tek
        // bakar, iptal edilmezse her resend bir çalışan davet linki daha bırakır.
        var now = DateTime.UtcNow;
        // "Şifremi unuttum" anonim uçtan da gelir; orada tenant filtresi hiçbir satırı göstermez.
        var oldTokens = await _db.OneTimeTokens
            .IgnoreQueryFilters()
            .Where(t => t.UserId == user.Id && t.Purpose == purpose
                        && !t.IsUsed && t.ExpiresAt > now)
            .ToListAsync(ct);
        foreach (var old in oldTokens)
            old.IsUsed = true;

        var rawToken = TokenGenerator.Generate();
        _db.OneTimeTokens.Add(new OneTimeToken
        {
            // Tenant bağlamında interceptor zaten damgalar; anonim uçta kişinin işletmesi geçerli.
            TenantId = user.TenantId,
            UserId = user.Id,
            TokenHash = TokenHasher.Hash(rawToken),
            Purpose = purpose,
            ExpiresAt = now.Add(lifetime),
        });
        return (rawToken, now.Add(lifetime));
    }

    // Tenant tablosunda global filtre YOK → işletme açıkça kişinin TenantId'siyle bulunur.
    private async Task<string?> TenantNameAsync(User user, CancellationToken ct)
        => await _db.Tenants.Where(t => t.Id == user.TenantId).Select(t => t.Name).FirstOrDefaultAsync(ct) is { } name
            ? EmailText.Name(name) : null;

    private Task MailAsync(User user, string rawToken, string? tenantName, CancellationToken ct)
    {
        var link = _appUrl.InviteLink(rawToken);
        return _email.SendAsync(
            user.Email!,
            $"{tenantName ?? "Shiftle"}: ekibe davet edildin",
            EmailLayout.Build(
                _appUrl,
                $"{tenantName ?? "İşletmen"} seni ekibine davet etti",
                user.FullName,
                ["Shiftle, ekibinin vardiyalarını ve günlük işlerini takip ettiği uygulama. Başlamak için şifreni belirle."],
                "Şifremi belirle",
                link,
                "Bağlantı 7 gün geçerlidir ve bir kez kullanılır. Bu daveti beklemiyorsan bu e-postayı dikkate alma.",
                privacyLink: true),
            ct);
    }
}
