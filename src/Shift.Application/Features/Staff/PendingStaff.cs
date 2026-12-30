using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Domain.Entities;

namespace Shift.Application.Features.Staff;

// Kod ve e-posta yalnız hesabı açılmamış kişi içindir: şifresi olan birine yeni davet, hesabı ele geçirme kapısıdır.
internal static class PendingStaff
{
    public static async Task<User> FindAsync(IShiftDbContext db, Guid userId, CancellationToken ct)
    {
        // İşletme filtresi otomatik: başka işletmenin kişisi "bulunamadı"dır.
        var user = await db.Users.FirstOrDefaultAsync(u => u.Id == userId, ct)
            ?? throw new KeyNotFoundException("Kullanıcı bulunamadı.");
        if (user.IsActive)
            throw new InvalidOperationException("Kullanıcı zaten aktif, davet gerekmez.");
        if (!user.IsPending())
            throw new InvalidOperationException("Bu kişi pasif. Önce yeniden aç.");
        return user;
    }
}
