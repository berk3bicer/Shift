using Shift.Domain.Common;

namespace Shift.Domain.Entities;

public enum SubscriptionEventType
{
    TimeAdded = 0,  // süre eklendi ya da düzeltildi (Days, eksi olabilir)
    Paid = 1,       // ödeme alındı (Months, Amount)
    Suspended = 2,
    Resumed = 3,
    CodeUsed = 4    // kart kodu kullanıldı (Days)
}

// Kurucunun yönetim ekranında bir işletme için yaptığı işlem. Silinmez, değiştirilmez.
public class SubscriptionEvent : BaseEntity, ITenantEntity
{
    public Guid TenantId { get; set; }
    public Tenant Tenant { get; set; } = null!;

    public SubscriptionEventType Type { get; set; }
    public int? Days { get; set; }
    public int? Months { get; set; }
    public decimal? Amount { get; set; }
    public DateTime EndsAt { get; set; } // işlemden sonraki bitiş
    public string? Note { get; set; }
    public string By { get; set; } = string.Empty; // işlemi yapanın e-postası
}
