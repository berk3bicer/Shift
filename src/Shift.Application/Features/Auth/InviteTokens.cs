using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Security;
using Shift.Domain.Entities;

namespace Shift.Application.Features.Auth;

// Davet bağlantısı (e-posta) ve yüz yüze kod aynı kurala bağlıdır: yalnız hesabı açılmamış kişi için geçerli.
internal static class InviteTokens
{
    public static async Task<OneTimeToken> FindAsync(IShiftDbContext db, string rawToken, CancellationToken ct)
    {
        var hash = TokenHasher.Hash(rawToken ?? "");
        // Anonim uç: tenant context yok → filtre bypass (RefreshHandler deseni).
        var token = await db.OneTimeTokens.IgnoreQueryFilters().Include(t => t.User)
            .FirstOrDefaultAsync(t => t.TokenHash == hash
                && (t.Purpose == TokenPurpose.Invite || t.Purpose == TokenPurpose.InviteCode), ct);
        // Tek mesaj: neden geçersiz olduğu dışarı sızdırılmaz.
        if (token is null || !token.IsActive || !token.User.IsPending())
            throw new InvalidOperationException("Davet bağlantısı geçersiz veya süresi dolmuş.");
        return token;
    }
}
