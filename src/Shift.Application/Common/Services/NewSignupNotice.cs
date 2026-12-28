using Microsoft.Extensions.Logging;
using Shift.Application.Common.Interfaces;
using Shift.Application.Features.Subscription;
using Shift.Domain.Entities;

namespace Shift.Application.Common.Services;

// Yeni işletme kaydolunca Shiftle'ın kendi posta kutusuna (Billing:ContactEmail) giden haber.
// Adres boşsa gitmez. Telefon ve e-posta yazılmaz: onlar yönetim ekranında.
public class NewSignupNotice(IEmailSender email, AppUrlOptions appUrl, BillingInfo billing, ILogger<NewSignupNotice> log)
{
    // Hata fırlatmaz: haber gitmedi diye müşterinin kaydı bozulmasın.
    public async Task SendAsync(Tenant tenant, string ownerName, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(billing.ContactEmail)) return;

        var business = EmailText.Name(tenant.Name);
        try
        {
            await email.SendAsync(
                billing.ContactEmail,
                $"Yeni kayıt: {business}",
                EmailLayout.Build(
                    appUrl,
                    $"Yeni kayıt: {business}",
                    null,
                    [$"{EmailText.Name(ownerName)}, {business} ({Kind(tenant.Type)}) için hesap açtı. {Tenant.TrialDays} günlük denemesi başladı."],
                    "Yönetimde aç",
                    appUrl.Page("/yonetim/isletmeler"),
                    "Telefonu ve e-postası yönetim ekranında."),
                ct);
        }
        catch (Exception ex)
        {
            log.LogError(ex, "Yeni kayıt haberi gönderilemedi: {TenantId}", tenant.Id);
        }
    }

    private static string Kind(BusinessType type) => type switch
    {
        BusinessType.Cafe => "kafe",
        BusinessType.Restaurant => "restoran",
        BusinessType.Bakery => "fırın",
        BusinessType.FastFood => "fast food",
        BusinessType.Retail => "mağaza ve perakende",
        BusinessType.FoodService => "yeme içme",
        BusinessType.Hospitality => "konaklama",
        BusinessType.Production => "üretim ve depo",
        BusinessType.Wellness => "sağlık, spor ve bakım",
        BusinessType.Services => "hizmet",
        _ => "diğer",
    };
}
