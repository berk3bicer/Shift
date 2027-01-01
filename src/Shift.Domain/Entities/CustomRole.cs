using Shift.Domain.Common;

namespace Shift.Domain.Entities;

// İşletme sahibinin kendi kurduğu rol: adı ve neleri yapabileceği işletmeye özeldir.
// Bu rolü taşıyan kişinin UserRole'ü RoleType.Custom, User.CustomRoleId'si bu satırdır.
public class CustomRole : BaseEntity, ITenantEntity
{
    public Guid TenantId { get; set; }
    public string Name { get; set; } = string.Empty;
    public Permission Permissions { get; set; }

    // İznine ve puantajına şube yöneticisi de karar verir; false = yalnız işletme sahibi.
    public bool UnderManager { get; set; } = true;
}

// Bir rolün açabildiği işler (menüdeki modüller). Sayılar DB'de durur: değiştirme, yenisini sona ekle.
// Burada olmayan işler (şube, rol, saat ücreti, bordro kapatma, istenen belge türleri, ayarlar, abonelik) yalnız sahibindir.
[Flags]
public enum Permission
{
    None = 0,
    Schedule = 1 << 0,        // Çizelgeyi yazar, yayınlar, yerine kişi arar
    ShiftRequests = 1 << 1,   // Takas ve havuz taleplerine karar verir
    TimeOff = 1 << 2,         // İzin ve müsaitlik taleplerine karar verir
    TimeClock = 1 << 3,       // Giriş çıkışları görür, QR kodunu gösterir
    ClockFix = 1 << 4,        // Puantajı ve fazla mesaiyi onaylar, saati düzeltir (TimeClock'u da açar)
    Team = 1 << 5,            // Personel davet eder, pasifleştirir, pozisyonunu değiştirir
    Pay = 1 << 6,             // Ücret, maliyet ve bordroyu görür
    Reports = 1 << 7,         // Çalışılan saatlerin raporu
    Tips = 1 << 8,            // Bahşiş dağıtır
    Tasks = 1 << 9,           // Görev verir ve düzenler
    Training = 1 << 10,       // Beceri tablosunu görür, öğrenileni onaylar
    TrainingCards = 1 << 11,  // Eğitim kartı yazar (Training'i de açar)
    Checklists = 1 << 12,     // Kontrol listesi hazırlar (listeyi doldurmak herkese açıktır)
    Hygiene = 1 << 13,        // Hijyen defterini görür ve yazdırır
    ManagerNotes = 1 << 14,   // Yöneticilere yazılan notları görür, her notu siler
    Announcements = 1 << 15,  // Duyuru yazar
    Pulse = 1 << 16,          // Vardiya nabzını görür, teşekkür eder
    ClockSettings = 1 << 17,  // Giriş-çıkış yöntemini ve mola kaydını ayarlar (TimeClock'u da açar)
    DayClose = 1 << 18,       // Günün açıklarını görür, günü kapatır
    Documents = 1 << 19,      // Ekibin belgelerini ve dosyalarını görür, ekler
    Stock = 1 << 20,          // Stoğu sayar, sipariş hazırlar, gelen malı işler
}

public static class Permissions
{
    public const Permission All = (Permission)((1 << 21) - 1);

    // Hazır rollerin izinleri. Yöneticide Pay'i sahip kişi kişi kapatabilir (User.PayHidden).
    public static Permission Of(RoleType role) => role switch
    {
        RoleType.Owner => All,
        RoleType.Manager => All & ~(Permission.ClockSettings | Permission.Documents), // sahip kendi rolünde açar
        RoleType.AssistantManager => Permission.Schedule | Permission.TimeClock | Permission.Tasks | Permission.Training | Permission.Hygiene | Permission.DayClose | Permission.Stock,
        RoleType.Trainer => Permission.Tasks | Permission.Training | Permission.TrainingCards | Permission.Hygiene,
        _ => Permission.None
    };

    // Biri diğeri olmadan çalışmayan izinleri tamamlar.
    public static Permission Complete(this Permission p)
    {
        if ((p & (Permission.ClockFix | Permission.ClockSettings)) != 0) p |= Permission.TimeClock;
        if (p.HasFlag(Permission.TrainingCards)) p |= Permission.Training;
        return p & All;
    }
}
