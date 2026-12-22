using Shift.Domain.Common;

namespace Shift.Domain.Entities;

// Personelin TEKRAR EDEN müsait OLMADIĞI zaman dilimi.
// "Salı 13:00–18:00 okul var, çalışamam" gibi. Haftalık desen — tarihi yok, sadece gün+saat.
// Time Off'tan farkı: bu tekrar eder (her Salı), Time Off tek seferlik tarih aralığıdır.
//
// Model: BLACKLIST. Varsayılan personel her zaman müsaittir; burada yalnızca
// müsait OLMADIĞI dilimleri girer. Kayıt yoksa → o gün tamamen müsait.
public class Availability : BaseEntity, ITenantEntity
{
    public Guid TenantId { get; set; }

    public Guid UserId { get; set; }
    public User User { get; set; } = null!;

    // Haftanın günü (Pazar=0 ... Cumartesi=6) — System.DayOfWeek enum'u.
    public DayOfWeek DayOfWeek { get; set; }

    // Müsait OLMADIĞI saat aralığı. Tarih yok, sadece saat (TimeOnly).
    // Tüm gün müsait değilse: 00:00–23:59 girilir.
    public TimeOnly StartTime { get; set; }
    public TimeOnly EndTime { get; set; }

    // Neden müsait değil? ("Okul", "Diğer iş"). 7shifts'te zorunlu; bizde opsiyonel.
    public string? Reason { get; set; }

    // Personelin bildirdiği saat yönetici onaylayana kadar sayılmaz; yöneticinin girdiği
    // doğrudan onaylıdır. Çizelge ve uyarılar yalnız Approved kayıtlara bakar.
    public AvailabilityStatus Status { get; set; } = AvailabilityStatus.Pending;
    public Guid? DecidedByUserId { get; set; } // karar veren ya da kaydı giren yönetici

    // Bu haftalık dilim verilen vardiyayla kesişiyor mu? Gece yarısını aşan vardiya iki güne
    // değer; tam 00:00'da biten vardiya ertesi güne değmez.
    public bool Blocks(DateTime start, DateTime end)
    {
        var last = DateOnly.FromDateTime(end.AddTicks(-1));
        for (var day = DateOnly.FromDateTime(start); day <= last; day = day.AddDays(1))
            if (day.DayOfWeek == DayOfWeek && day.ToDateTime(StartTime) < end && day.ToDateTime(EndTime) > start)
                return true;
        return false;
    }
}

public enum AvailabilityStatus
{
    Pending = 0,   // Yönetici kararı bekliyor
    Approved = 1,  // Müsaitliğe yazıldı
    Rejected = 2   // Yönetici onaylamadı
}