using System.Security.Claims;
using Microsoft.AspNetCore.Authentication;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;

namespace Shift.API;

// Token'daki rol, token yenilenene kadar (15 dk) eski kalır. Rol her istekte DB'den okunur: sahip birinin
// rolünü değiştirince kapılar ([Authorize(Roles = ...)]) ve menü de hemen değişir.
public class CurrentRoleClaims : IClaimsTransformation
{
    private readonly IShiftDbContext _db;

    public CurrentRoleClaims(IShiftDbContext db) => _db = db;

    public async Task<ClaimsPrincipal> TransformAsync(ClaimsPrincipal principal)
    {
        if (principal.Identity is not ClaimsIdentity { IsAuthenticated: true } identity
            || !Guid.TryParse(principal.FindFirst("userId")?.Value, out var userId)) return principal; // kurucunun oturumu

        // Oturum henüz kurulmadı, işletme süzgeci çalışmaz; kişi kimliği zaten tektir.
        var roles = await _db.UserRoles.IgnoreQueryFilters().AsNoTracking()
            .Where(ur => ur.UserId == userId).Select(ur => ur.Role.Type).ToListAsync();
        if (roles.Count == 0) return principal;

        var current = new ClaimsIdentity(identity.Claims.Where(c => c.Type != ClaimTypes.Role),
            identity.AuthenticationType, identity.NameClaimType, ClaimTypes.Role);
        current.AddClaims(roles.Select(r => new Claim(ClaimTypes.Role, r.ToString())));
        return new ClaimsPrincipal(current);
    }
}
