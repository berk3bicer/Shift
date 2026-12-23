using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Domain.Entities;

namespace Shift.Application.Features.Staff;

public static class CustomRoles
{
    // Kişiye yazılacak özel rol: yalnız rol "Custom" ise doludur ve bu işletmenin olmalıdır.
    public static async Task<Guid?> ResolveAsync(IShiftDbContext db, RoleType role, Guid? wanted, CancellationToken ct)
    {
        if (role != RoleType.Custom) return null;
        if (wanted is { } id && await db.CustomRoles.AnyAsync(r => r.Id == id, ct)) return id;
        throw new InvalidOperationException("Bu rol artık yok. Sayfayı yenileyip yeniden seç.");
    }
}
