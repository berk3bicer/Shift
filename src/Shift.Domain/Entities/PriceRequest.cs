using Shift.Domain.Common;

namespace Shift.Domain.Entities;

// Sitedeki "neyi düzene sokmak istiyorsun?" sorusunun seçenekleri. Değerler marketing/components/visuals/PriceAsk.tsx
// ve web/lib/price-request.ts ile aynıdır; sayıları değiştirme, yenisini sona ekle.
[Flags]
public enum PriceNeed
{
    None = 0,
    Schedule = 1,
    Clock = 2,
    Pay = 4,
    Tasks = 8,
    StaffFiles = 16,
    Communication = 32,
    All = Schedule | Clock | Pay | Tasks | StaffFiles | Communication
}

// Tanıtım sitesinden fiyat isteyen ziyaretçi. İşletmeye ait değildir, yalnız kurucu görür (/yonetim/istekler).
// KVKK metnindeki söz: en geç 6 ay içinde silinir (PriceRequestCleanup).
public class PriceRequest : BaseEntity
{
    public string Name { get; set; } = string.Empty;
    public string Business { get; set; } = string.Empty;
    public string Email { get; set; } = string.Empty;
    public string? Phone { get; set; }
    public int People { get; set; } // 40 = 40 ve üzeri
    public int Branches { get; set; }
    public BusinessType Type { get; set; }
    public PriceNeed Needs { get; set; }
    public string? Message { get; set; }
    public DateTime? HandledAt { get; set; } // kurucu ulaştı
}
