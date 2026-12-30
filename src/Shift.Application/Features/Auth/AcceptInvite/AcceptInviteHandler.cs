using MediatR;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Logging.Abstractions;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;
using Shift.Domain.Entities;

namespace Shift.Application.Features.Auth.AcceptInvite;

// Davet kabulü: gelen ham token hash'lenip aranır (DB'de ham token yok),
// eşleşme aktifse şifre konur + kullanıcı aktifleşir + token tüketilir. Tek SaveChanges.
// Yüz yüze kodda e-postayı kişi yazar; adres kanıtlanmadığı için ayrıca doğrulama postası gider.
public class AcceptInviteHandler : IRequestHandler<AcceptInviteCommand, AcceptInviteResult>
{
    private readonly IShiftDbContext _db;

    private readonly EmailVerificationService? _verification;
    private readonly ILogger<AcceptInviteHandler> _log;

    public AcceptInviteHandler(IShiftDbContext db, EmailVerificationService? verification = null,
        ILogger<AcceptInviteHandler>? log = null)
    {
        _db = db;
        _verification = verification;
        _log = log ?? NullLogger<AcceptInviteHandler>.Instance;
    }

    public async Task<AcceptInviteResult> Handle(AcceptInviteCommand request, CancellationToken ct)
    {
        var token = await InviteTokens.FindAsync(_db, request.Token, ct);
        var user = token.User;
        var byCode = token.Purpose == TokenPurpose.InviteCode;

        // Hata token'ı tüketmez: kişi adresi düzeltip yeniden dener.
        if (byCode)
        {
            if (!EmailText.IsValid(request.Email))
                throw new InvalidOperationException("E-posta geçersiz.");
            var email = EmailText.Clean(request.Email!);
            if (await _db.Users.IgnoreQueryFilters()
                    .AnyAsync(u => u.Id != user.Id && u.Email != null && u.Email.ToLower() == email, ct))
                throw new InvalidOperationException("Bu e-posta başka bir hesapta kullanılıyor.");
            user.Email = email;
        }

        token.User.PasswordHash = BCrypt.Net.BCrypt.HashPassword(request.Password);
        token.User.IsActive = true; // artık login olabilir
        // Davet bağlantısı bu adrese gitmişti; kodda yazılan adres ise henüz kanıtlanmadı.
        token.User.EmailVerifiedAt = byCode ? null : token.User.EmailVerifiedAt ?? DateTime.UtcNow;

        // Tek kullanım: kişinin bütün açık davet bağlantıları ve kodları kapanır.
        foreach (var open in await _db.OneTimeTokens.IgnoreQueryFilters()
                     .Where(t => t.UserId == user.Id && !t.IsUsed
                         && (t.Purpose == TokenPurpose.Invite || t.Purpose == TokenPurpose.InviteCode))
                     .ToListAsync(ct))
            open.IsUsed = true;

        // Oturumsuz akış: tenant sağlayıcısı yok → hedef tenant'ın sahip/yöneticilerini filtresiz bul,
        // TenantId'yi açıkça yaz.
        var tenantId = token.User.TenantId;
        var managerIds = await _db.UserRoles.IgnoreQueryFilters()
            .Where(ur => ur.TenantId == tenantId && (ur.Role.Type == RoleType.Owner || ur.Role.Type == RoleType.Manager
                || (ur.User.CustomRole != null && (ur.User.CustomRole.Permissions & Permission.Team) != 0)))
            .Select(ur => ur.UserId).Distinct().ToListAsync(ct);
        foreach (var id in managerIds.Where(id => id != token.User.Id))
            Notifier.Add(_db, id, NotificationType.StaffJoined,
                byCode ? $"{token.User.FullName} hesabını açtı, artık giriş yapabilir."
                    : $"{token.User.FullName} davetini kabul etti, artık giriş yapabilir.", token.User.Id, tenantId);

        _db.ConsentRecords.Add(new ConsentRecord
        {
            TenantId = tenantId, UserId = token.User.Id, TextVersion = request.KvkkVersion!,
            Source = ConsentSource.Invite, IpAddress = request.ClientIp
        });

        await _db.SaveChangesAsync(ct);

        if (byCode && _verification is not null)
        {
            // Hesap açıldı; posta gitmese de kabul bozulmaz.
            try { await _verification.SendAsync(user, ct); }
            catch (Exception ex) when (ex is not OperationCanceledException)
            {
                _log.LogWarning("Doğrulama e-postası gönderilemedi ({UserId}): {Error}", user.Id, ex.Message);
            }
        }

        return new AcceptInviteResult(user.Email!);
    }
}
