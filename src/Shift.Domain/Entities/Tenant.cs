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

    // Giriş / çıkış listesi şablonu bir kez düzenlendi: boş liste de sahibin kararıdır, önerilen geri gelmez.
    public bool EntryListEdited { get; set; }
    public bool ExitListEdited { get; set; }

    public const int TrialDays = 30;

    // Bir Tenant'ın birden çok kullanıcısı olur
    public ICollection<User> Users { get; set; } = new List<User>();

    // Bir Tenant'ın birden çok şubesi olur
    public ICollection<Branch> Branches { get; set; } = new List<Branch>();
}

public enum BusinessType
{
    // Değerler kayıtta durur, yeniden numaralanmaz. FoodService, Wellness ve Services geniş eski alanlardır:
    // artık sorulmaz ama eski işletmelerde yaşar (hazır paketi SectorCatalog.For seçer).
    Cafe = 0,
    Restaurant = 1,
    Bakery = 2,
    FastFood = 3,
    Retail = 4,
    FoodService = 5,
    Hospitality = 6,
    Production = 7,
    Wellness = 8,
    Services = 9,
    Other = 10,
    Market = 11,
    FuelStation = 12,
    Beauty = 13,
    Gym = 14,
    Clinic = 15,
    CareHome = 16,
    Cleaning = 17,
    Security = 18,
    Logistics = 19
}