using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;
using Shift.Domain.Entities;

namespace Shift.Application.Features.Auth.Login;

public class LoginHandler : IRequestHandler<LoginCommand, LoginResult>
{
    private static readonly Lazy<string> DummyHash = new(() => BCrypt.Net.BCrypt.HashPassword(Guid.NewGuid().ToString()));

    private readonly IShiftDbContext _db;
    private readonly IJwtTokenGenerator _jwt;

    public LoginHandler(IShiftDbContext db, IJwtTokenGenerator jwt)
    {
        _db = db;
        _jwt = jwt;
    }

    public async Task<LoginResult> Handle(LoginCommand request, CancellationToken ct)
    {
        var email = EmailText.Clean(request.Email);
        // Login'de henüz tenant bilinmiyor -> filtreyi bypass et, e-postayla global ara
        var user = await _db.Users
            .IgnoreQueryFilters()
            .FirstOrDefaultAsync(u => u.Email != null && u.Email.ToLower() == email, ct);

        // Kayıtsız e-posta ya da şifresi hiç konmamış davetli: şifre yine de bir hash'e karşı denenir.
        // Yoksa cevap belirgin biçimde hızlı döner ve e-postanın kayıtlı olup olmadığını söyler.
        var hash = string.IsNullOrEmpty(user?.PasswordHash) ? DummyHash.Value : user.PasswordHash;
        if (!BCrypt.Net.BCrypt.Verify(request.Password, hash) || user is null || hash != user.PasswordHash)
            throw new UnauthorizedAccessException("E-posta veya şifre hatalı.");

        if (!user.IsActive)
            throw new UnauthorizedAccessException("Hesap aktif değil.");

        // Kullanıcının rollerini çek
        var roles = await _db.UserRoles
            .IgnoreQueryFilters()
            .Where(ur => ur.UserId == user.Id)
            .Join(_db.Roles, ur => ur.RoleId, r => r.Id, (ur, r) => r.Type)
            .ToListAsync(ct);

        var token = _jwt.GenerateToken(user, roles);

        // Refresh token üret, hash'leyip kaydet, ham halini dön
        var refreshToken = _jwt.GenerateRefreshToken();
        _db.RefreshTokens.Add(new RefreshToken
        {
            TenantId = user.TenantId,
            UserId = user.Id,
            FamilyId = Guid.NewGuid(),
            TokenHash = Shift.Application.Common.Security.TokenHasher.Hash(refreshToken),
            ExpiresAt = DateTime.UtcNow.Add(RefreshToken.Lifetime)
        });
        await _db.SaveChangesAsync(ct);

        return new LoginResult(token, refreshToken, user.Id, user.TenantId);
    }
}