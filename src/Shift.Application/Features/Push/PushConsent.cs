using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Domain.Entities;

namespace Shift.Application.Features.Push;

// Telefon bildirimi rızası KİŞİYE aittir, cihaza değil: son kayıt geçerlidir. Abonelik ve gönderim aynı yere bakar.
public static class PushConsent
{
    /// Push = verdi, PushWithdrawn = geri aldı, null = hiç sorulmadı.
    public static Task<ConsentSource?> LastAsync(IShiftDbContext db, Guid userId, CancellationToken ct)
        => db.ConsentRecords.IgnoreQueryFilters()   // gönderim arka planda çalışır, işletme bağlamı yoktur
            .Where(c => c.UserId == userId && (c.Source == ConsentSource.Push || c.Source == ConsentSource.PushWithdrawn))
            .OrderByDescending(c => c.CreatedAt).Select(c => (ConsentSource?)c.Source).FirstOrDefaultAsync(ct);
}
