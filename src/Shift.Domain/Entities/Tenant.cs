using Shift.Domain.Common;

namespace Shift.Domain.Entities;

public class Tenant : BaseEntity
{
    public string Name { get; set; } = string.Empty;
    public BusinessType Type { get; set; }
    public bool IsActive { get; set; } = true; // false: kurucu askıya aldı (salt okunur)

    // Abonelik yalnız tarihlerden okunur (Application: SubscriptionRules); "süresi doldu" diye bir
    // bayrak ve onu çevirecek gece işi yok. Hepsi gerçek UTC.
    public DateTime TrialEndsAt { get; set; } = DateTime.UtcNow.AddDays(TrialDays);
    public DateTime? PaidUntil { get; set; }

    // Bitiş hatırlatması bir kez gitsin: hangi bitiş tarihi için, en son hangi eşik (7 ya da 1 gün).
    // Tarih uzarsa eşleşme bozulur ve hatırlatmalar yeni tarih için baştan başlar.
    public DateTime? ReminderSentFor { get; set; }
    public int? ReminderStage { get; set; }

    // Kurucunun "tekrar ara" günü (İstanbul takvimi). Son görüşme notuyla birlikte belirlenir.
    public DateOnly? CallBackOn { get; set; }

    // Sahip ana sayfadaki "Başlangıç" kartını kapattı.
    public DateTime? SetupGuideClosedAt { get; set; }

    public const int TrialDays = 30;

    // Bir Tenant'ın birden çok kullanıcısı olur
    public ICollection<User> Users { get; set; } = new List<User>();

    // Bir Tenant'ın birden çok şubesi olur
    public ICollection<Branch> Branches { get; set; } = new List<Branch>();
}

public enum BusinessType
{
    Cafe = 0,
    Restaurant = 1,
    Bakery = 2,
    FastFood = 3
}