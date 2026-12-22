using Shift.Domain.Common;

namespace Shift.Domain.Entities;

// Kanun uyarısına rağmen yayınlanan planın yazılı gerekçesi. Kayıt değişmez ve silinmez:
// denetimde "neden böyle planlandı" sorusunun cevabı. Aynı uyarı için birden çok kayıt olabilir.
// Uyarı kişi + kural + dönem ile tanınır; vardiya silinip yeniden açılsa da gerekçe kaybolmaz.
public class LaborRuleReason : BaseEntity, ITenantEntity
{
    public Guid TenantId { get; set; }
    public Guid BranchId { get; set; }
    public Guid UserId { get; set; }
    public LaborRule Rule { get; set; }
    public DateOnly Period { get; set; }

    // Gerekçe yazıldığı andaki aşım. Aşım sonradan büyürse bu gerekçe yetmez, yenisi istenir.
    public decimal Value { get; set; }
    public string Message { get; set; } = null!;   // o anki uyarı metni
    public string Reason { get; set; } = null!;
    public Guid CreatedByUserId { get; set; }
}

public enum LaborRule
{
    DailyLimit = 1,      // md. 63: günde 11 saat
    NightLimit = 2,      // md. 69: gece çalışması 7,5 saat
    RestBetween = 3,     // Postalar Yön. md. 9: iki vardiya arası 11 saat
    WeeklyRest = 4,      // md. 46: 7 günde kesintisiz 24 saat
    AnnualOvertime = 5,  // md. 41: yılda 270 saat fazla çalışma
    WeeklyHours = 6      // md. 41: haftalık eşik — yasak değil, fazla mesai bilgisi
}
