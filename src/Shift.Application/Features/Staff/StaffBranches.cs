using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;

namespace Shift.Application.Features.Staff;

public static class StaffBranches
{
    // Kişinin yetkili olacağı şubeler. "Bütün şubeler" de satır satır yazılır: çizelge, bildirim ve yetki
    // sorguları tek yere (UserBranches) bakar. Yeni açılan şubeyi CreateBranchHandler ekler.
    public static async Task<List<Guid>> ResolveAsync(
        IShiftDbContext db, IEnumerable<Guid> wanted, bool all, CancellationToken ct)
    {
        if (all)
        {
            var every = await db.Branches.Select(b => b.Id).ToListAsync(ct);
            return every.Count > 0 ? every : throw new InvalidOperationException("Önce bir şube ekle.");
        }
        var ids = wanted.Distinct().ToList();
        if (ids.Count == 0 || await db.Branches.CountAsync(b => ids.Contains(b.Id), ct) != ids.Count)
            throw new InvalidOperationException("Şube bulunamadı.");
        return ids;
    }
}
