using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Security;
using Shift.Domain.Entities;

namespace Shift.Application.Features.Auth.Refresh;

public class RefreshHandler : IRequestHandler<RefreshCommand, RefreshResult>
{
    public static readonly TimeSpan RotationGrace = TimeSpan.FromSeconds(60);

    private readonly IShiftDbContext _db;
    private readonly IJwtTokenGenerator _jwt;

    public RefreshHandler(IShiftDbContext db, IJwtTokenGenerator jwt)
    {
        _db = db;
        _jwt = jwt;
    }

    public async Task<RefreshResult> Handle(RefreshCommand request, CancellationToken ct)
    {
        var incomingHash = TokenHasher.Hash(request.RefreshToken);

        // Token'ı hash'iyle bul (tenant context yok -> filtre bypass)
        var stored = await _db.RefreshTokens
            .IgnoreQueryFilters()
            .Include(rt => rt.User)
            .FirstOrDefaultAsync(rt => rt.TokenHash == incomingHash, ct);

        // Aynı anda açılan sekmeler/istekler aynı token'la gelir: ilk istek token'ı döndürür,
        // diğerleri kısa bir süre daha kabul edilir (yoksa kullanıcı durup dururken düşer).
        var now = DateTime.UtcNow;
        var justRotated = stored is { RotatedAt: { } rotatedAt }
            && now - rotatedAt <= RotationGrace && stored.ExpiresAt > now;
        if (stored is null || !(stored.IsActive || justRotated))
        {
            // Çoktan değiştirilmiş token yeniden geldi: birinin elinde kopyası olabilir.
            // Hangisinin gerçek kişi olduğu bilinemez → o oturum kapanır, yeniden giriş istenir.
            if (stored is { RotatedAt: not null, FamilyId: { } family })
            {
                foreach (var t in await _db.RefreshTokens.IgnoreQueryFilters()
                             .Where(t => t.UserId == stored.UserId && t.FamilyId == family && (!t.IsRevoked || t.RotatedAt != null))
                             .ToListAsync(ct))
                    t.Revoke();
                await _db.SaveChangesAsync(ct);
            }
            throw new UnauthorizedAccessException("Geçersiz veya süresi dolmuş oturum.");
        }

        // Pasifleştirilen personel oturumunu yenileyemez.
        if (!stored.User.IsActive)
            throw new UnauthorizedAccessException("Hesap aktif değil.");

        // Rotasyon: eskisini iptal et (ilk değişim anı korunur, tolerans uzamaz)
        stored.IsRevoked = true;
        stored.RotatedAt ??= now;
        stored.FamilyId ??= stored.Id; // bu alan eklenmeden önce açılmış oturum

        // Kullanıcının rollerini çek (yeni access token için)
        var roles = await _db.UserRoles
            .IgnoreQueryFilters()
            .Where(ur => ur.UserId == stored.UserId)
            .Join(_db.Roles, ur => ur.RoleId, r => r.Id, (ur, r) => r.Type)
            .ToListAsync(ct);

        // Yeni çift üret
        var newAccessToken = _jwt.GenerateToken(stored.User, roles);
        var newRefreshToken = _jwt.GenerateRefreshToken();

        _db.RefreshTokens.Add(new RefreshToken
        {
            TenantId = stored.TenantId,
            UserId = stored.UserId,
            FamilyId = stored.FamilyId,
            TokenHash = TokenHasher.Hash(newRefreshToken),
            ExpiresAt = DateTime.UtcNow.Add(RefreshToken.Lifetime)
        });

        await _db.SaveChangesAsync(ct);

        return new RefreshResult(newAccessToken, newRefreshToken);
    }
}