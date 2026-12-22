using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Security;

namespace Shift.Application.Features.Auth.Logout;

// Çıkış: bu cihazın refresh token'ını iptal eder. Bilinmeyen token sessizce geçilir
// (çıkış her durumda başarılı görünmeli, token'ın varlığı da sızmamalı).
public record LogoutCommand(string? RefreshToken) : IRequest;

public class LogoutHandler : IRequestHandler<LogoutCommand>
{
    private readonly IShiftDbContext _db;

    public LogoutHandler(IShiftDbContext db) => _db = db;

    public async Task Handle(LogoutCommand request, CancellationToken ct)
    {
        if (string.IsNullOrEmpty(request.RefreshToken)) return;
        var hash = TokenHasher.Hash(request.RefreshToken);
        var stored = await _db.RefreshTokens.IgnoreQueryFilters()
            .FirstOrDefaultAsync(rt => rt.TokenHash == hash, ct);
        if (stored is null) return;
        stored.Revoke();
        await _db.SaveChangesAsync(ct);
    }
}
