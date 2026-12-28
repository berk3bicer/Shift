using Shift.Domain.Common;

namespace Shift.Domain.Entities;

// İşletme bazlı fazla mesai ve çarpan ayarları.
// Tenant başına TEK kayıt (bir işletmenin bir çarpan seti vardır).
// OvertimeCalculator (Gün 10) bu ayarları okuyup mesai tutarını hesaplar.
//
// Neden BranchId yok: çarpanlar işletme genelinde geçerli (yasa şubeye göre
// değişmez). İleride şube bazlı istenirse nullable BranchId eklenir.
public class OvertimeSettings : BaseEntity, ITenantEntity
{
    public Guid TenantId { get; set; }

    // ── Haftalık fazla mesai eşiği ──
    // İş Kanunu: haftalık 45 saati aşan kısım fazla mesaidir.
    // Sabit 45 yerine alan tutuyoruz ki ileride parametrik olsun
    // (ShiftRuleChecker'daki sabit 45'in parametrik karşılığı).
    public decimal WeeklyOvertimeThresholdHours { get; set; } = 45m;

    // Fazla mesai zam çarpanı. İş Kanunu: %50 zamlı → çarpan 1.5.
    // "Normal saat ücreti × 1.5" demek. Ayarlanabilir (bazı işletmeler farklı verir).
    public decimal OvertimeMultiplier { get; set; } = 1.5m;

    // ── Gece çarpanı ──
    // Karar: çarpan TÜM vardiyaya uygulanır — bir vardiya gece penceresine bir dakika
    // bile değiyorsa o vardiyanın tüm saatleri "gece" sayılır (kısmi değil). Calculator
    // primi differential olarak ekler: gece saati × ücret × (çarpan−1).
    // Basit model (kullanıcı tercihi): yasal 7.5s gece limiti denetimi YOK,
    // sadece "gece vardiyasına katsayı". 1.0 = gece farkı yok (varsayılan kapalı).
    public decimal NightMultiplier { get; set; } = 1.0m;

    // Gece aralığının başı ve sonu (TimeOnly). Varsayılan: 20:00–06:00.
    // Bir vardiya bu aralığa değiyorsa NightMultiplier ile primlenir (tüm vardiya).
    public TimeOnly NightStart { get; set; } = new TimeOnly(20, 0);
    public TimeOnly NightEnd { get; set; } = new TimeOnly(6, 0);

    // ── Hafta sonu çarpanı ──
    // Check-in'i Cumartesi/Pazar olan vardiyaya uygulanır (tüm vardiya). 1.0 = fark yok.
    public decimal WeekendMultiplier { get; set; } = 1.0m;

    // ── Resmi tatil çarpanı ──
    // Resmi tatilde (HolidayCalendar) çalışılan saatlere uygulanır. 1.0 = fark yok.
    // Gece ve hafta sonu primlerinden bağımsızdır; aynı saate birden çok prim eklenebilir.
    public decimal HolidayMultiplier { get; set; } = 1.0m;

    // ── Giriş-çıkış toleransı (puantaj esnekliği) ──
    // Vardiya başlangıcından en fazla bu kadar dakika GEÇ giriş: "geç" sayılmaz ve ücret
    // vardiya başlangıcından hesaplanır (kesinti yok). Aşılırsa gerçek giriş saati esas.
    public int LateGraceMinutes { get; set; } = 5;

    // Vardiya bitişinden en fazla bu kadar dakika ERKEN çıkış: ücret vardiya bitişine
    // tamamlanır. Aşılırsa gerçek çıkış saati esas.
    public int EarlyLeaveGraceMinutes { get; set; } = 5;

    // true → giriş/çıkış yalnızca şubenin dönen QR kodunu okutarak yapılabilir
    // (panelden "Giriş yap" düğmesi kapanır). false → ikisi de serbest. Baştan açıktır, ayar kaydı
    // olmayan işletmede de geçerlidir; kodu okutamayan istek gönderir, kimse dışarıda kalmaz.
    public bool RequireQrClock { get; set; } = true;
    // false ("Düğmeler") iken düğmeyle yapılan her işlem onaya düşer (sahibinki düşmez).

    // ── Mola kaydı ──
    public bool TrackBreaks { get; set; } = true;

    // ── Puantaj yuvarlama ──
    // Ücretlendirilecek giriş/çıkış bu dakikaya en yakın kata yuvarlanır (0 = yuvarlama yok,
    // 5 / 10 / 15). Tolerans uygulandıktan SONRA işler; gerçek saat kaydı değişmez.
    public int ClockRoundingMinutes { get; set; } = 0;

    // ── Geç çıkış onayı ──
    // Vardiya bitiminden bu kadar dakikadan fazla sonra yapılan çıkışta, vardiya sonrası süre
    // yönetici onaylayana kadar ücrete girmez. Pay aşılmadıysa sürenin tamamı kendiliğinden sayılır.
    public bool RequireLateLeaveApproval { get; set; } = true;
    public int LateLeaveGraceMinutes { get; set; } = 15;

    // ── Otomatik mola düşme ──
    // Ücrete esas süre bu saati AŞARSA mola dakikası düşülür (İş Kanunu md. 68 ara dinlenme).
    // AutoBreakAfterHours = 0 → kapalı. Örn. 6 saat + 30 dk.
    public decimal AutoBreakAfterHours { get; set; } = 0m;
    public int AutoBreakMinutes { get; set; } = 30;

    // true → eşiği aşan fazla mesaisi olan hafta, yönetici onaylamadan dönem kapatılamaz
    // (ücret yine de ödenir; onay yazılı rıza/kayıt içindir).
    public bool RequireOvertimeApproval { get; set; } = false;

    // true → gece / hafta sonu primi YALNIZCA o saatlere uygulanır (varsayılan: tüm vardiya).
    public bool PremiumOnlyAffectedHours { get; set; } = false;

    // ── Kanun denetiminin sıkılığı ──
    // Varsayılan yalnız bilgi verir ve küçük aşımları göstermez: kafede plan dakikası dakikasına
    // tutmaz. Sıkı denetim isteyen işletme gerekçe zorunluluğunu açar.
    public LaborCheckMode LaborCheckMode { get; set; } = LaborCheckMode.Inform;
    public int LaborToleranceMinutes { get; set; } = 30;

    // Denetlenmeyen kurallar: LaborRule numarası n ise n. bit.
    public int DisabledLaborRules { get; set; } = 0;

    // Hafta başlamadan kaç gün önce "plan yayınlanmadı" hatırlatılsın. 0 = kapalı.
    // 3 = Cuma: ekip hafta sonuna planını bilerek girer.
    public int PublishReminderDays { get; set; } = 3;

    // Çıkıştan sonra "vardiyan nasıl geçti?" sorulsun mu.
    public bool PulseEnabled { get; set; } = true;

    // Cuma öğleden sonra "bu hafta kimseye teşekkür edilmedi" hatırlatması (yöneticiye).
    public bool ThanksReminder { get; set; } = true;

    // Personel "Saatlerim" ekranında tahmini kazancını görsün mü. Kapalıyken yalnız saatler görünür.
    public bool ShowPayToStaff { get; set; } = true;

    // Personel uygulamadan avans isteyebilsin mi.
    public bool AllowAdvanceRequests { get; set; } = true;
}

public enum LaborCheckMode
{
    Off = 0,            // hiç gösterme
    Inform = 1,         // çizelgede göster, hiçbir şeyi durdurma
    RequireReason = 2   // sınırı aşan plan gerekçesiz yayınlanamaz
}
