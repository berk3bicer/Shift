using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Domain.Entities;

namespace Shift.Application.Common.Services;

// Bildirimin şubesi alıcıya ancak birden çok şubesi varsa ve o şubeyi açabiliyorsa söylenir.
// Kural şube listesiyle aynıdır (ListBranchesHandler): sahip hepsini, diğerleri atandıklarını açar.
public static class RecipientBranches
{
    // Şube kimliği → adı. Tek şubesi olana boş döner. Push oturumsuz gönderildiği için işletme
    // filtreden değil kişinin kendisinden bulunur.
    public static async Task<Dictionary<Guid, string>> LoadAsync(IShiftDbContext db, Guid userId, CancellationToken ct)
    {
        var mine = await db.Branches.IgnoreQueryFilters()
            .Where(b => db.Users.Any(u => u.Id == userId && u.TenantId == b.TenantId)
                && (db.UserRoles.Any(ur => ur.UserId == userId && ur.Role.Type == RoleType.Owner)
                    || db.UserBranches.Any(ub => ub.UserId == userId && ub.BranchId == b.Id)))
            .Select(b => new { b.Id, b.Name }).ToListAsync(ct);
        return mine.Count > 1 ? mine.ToDictionary(b => b.Id, b => b.Name) : [];
    }

    // Bazı metinler şubeyle başlar ("Moda: Kapanış bitmedi..."); orada ad ikinci kez yazılmaz.
    public static bool Names(string message, string branch) => message.StartsWith(branch + ":", StringComparison.Ordinal);
}
