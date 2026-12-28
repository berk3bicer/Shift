using System.Globalization;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Shift.Application.Common.Interfaces;
using Shift.Application.Features.Subscription;

namespace Shift.Application.Common.Services;

// Bir işletme kart kodu kullanınca Shiftle'ın kendi posta kutusuna (Billing:ContactEmail) giden haber.
// Adres boşsa gitmez.
public class CardCodeNotice(IShiftDbContext db, IEmailSender email, AppUrlOptions appUrl, BillingInfo billing, ILogger<CardCodeNotice> log)
{
    // Hata fırlatmaz: kod kullanıldı, haber gitmedi diye müşteri hata görmesin. Kod loga yazılmaz.
    public async Task SendAsync(Guid tenantId, string code, RedeemCodeResult result, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(billing.ContactEmail)) return;

        try
        {
            var business = EmailText.Name(await db.Tenants.Where(t => t.Id == tenantId).Select(t => t.Name).FirstAsync(ct));
            var ends = BusinessTime.FromUtc(result.Status.EndsAt).ToString("d MMMM yyyy", CultureInfo.GetCultureInfo("tr-TR"));
            var text = CardCodeText.Display(CardCodeText.Normalize(code));
            await email.SendAsync(
                billing.ContactEmail,
                $"Kart kodu kullanıldı: {business}",
                EmailLayout.Build(
                    appUrl,
                    $"Kart kodu kullanıldı: {business}",
                    null,
                    [$"{business}, {text} kodunu kullandı. {result.Days} gün eklendi, yeni bitiş {ends}."],
                    "Yönetimde aç",
                    appUrl.Page("/yonetim/kodlar"),
                    "Kodların tamamı yönetim ekranında."),
                ct);
        }
        catch (Exception ex)
        {
            log.LogError(ex, "Kart kodu haberi gönderilemedi: {TenantId}", tenantId);
        }
    }
}
