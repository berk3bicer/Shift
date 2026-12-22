using Shift.Domain.Common;

namespace Shift.Domain.Entities;

// Bir personelin GERÇEK giriş-çıkış kaydı (dijital puantaj).
// Planlanan vardiyadan (Shift) farkı: bu gerçekte ne olduğudur.
// Mesai hesabı (Gün 10) bu kayıtların üstüne biner.
//
// "AÇIK KAYIT" deseni: ClockIn bir satır oluşturur (CheckOutTime = null = açık).
// ClockOut aynı satırı bulup CheckOutTime'ı doldurur (kapalı).
// Bir personelin aynı anda yalnızca BİR açık kaydı olabilir.
public class TimeClock : BaseEntity, ITenantEntity
{
    public Guid TenantId { get; set; }

    // Puantajı tutulan personel.
    public Guid UserId { get; set; }
    public User User { get; set; } = null!;

    // Hangi şubede çalıştı. Puantaj şube bazlı raporlanır.
    public Guid BranchId { get; set; }
    public Branch Branch { get; set; } = null!;

    // Giriş anı (UTC). ClockIn'de set edilir, hiç null olmaz.
    public DateTime CheckInTime { get; set; }

    // Çıkış anı (UTC). ClockIn'de NULL (kayıt açık) → ClockOut'ta dolar (kapalı).
    // Null ise personel hâlâ "içeride" / vardiyada demektir.
    public DateTime? CheckOutTime { get; set; }

    // Giriş hangi yöntemle yapıldı. Çıkış da aynı yöntemle varsayılır.
    public ClockMethod Method { get; set; }

    // Geç giriş tespit edildi mi? (o anki vardiyaya göre).
    // Mesai/raporlamada ve yönetici bildiriminde kullanılır.
    public bool IsLate { get; set; } = false;

    // Giriş anında eşleşen planlı vardiya (yoksa plansız giriş). Bordro, ücretlendirilecek
    // süreyi bu vardiyanın saatlerine göre toleranslı hesaplar. FK YOK (vardiya silinirse
    // kayıt kalsın; hesap gerçek saatlere döner).
    public Guid? ShiftId { get; set; }

    // Yönetici onayları: onaylı geç giriş / erken çıkış → ücret vardiya saatine tamamlanır
    // (tolerans süresini aşsa bile). Dönem kapanmadan değiştirilebilir.
    public bool LateApproved { get; set; } = false;
    public bool EarlyLeaveApproved { get; set; } = false;
    public Guid? ApprovedByUserId { get; set; }
    public DateTime? ApprovedAt { get; set; }

    // ── Yönetici düzeltmesi (denetim izi) ──
    // Unutulan çıkış / yanlış giriş saatini yönetici düzeltir. İlk düzeltmede orijinal saatler
    // saklanır, neden zorunlu; kim/ne zaman kayıtlıdır.
    public DateTime? OriginalCheckInTime { get; set; }
    public DateTime? OriginalCheckOutTime { get; set; }
    public Guid? CorrectedByUserId { get; set; }
    public DateTime? CorrectedAt { get; set; }
    public string? CorrectionNote { get; set; }
}

// Giriş-çıkış yöntemi. Spec: QR (personel telefonu) + PIN (tablet/Kiosk).
// GPS/fotoğraf doğrulama Faz 2 → şimdilik yalnızca yöntem tipini tutuyoruz.
public enum ClockMethod
{
    QR = 0,    // Personel kendi telefonundan QR okutur
    PIN = 1,   // Paylaşılan tablet (Kiosk Mode) üzerinden PIN
    Manual = 2 // Panelden "Giriş yap / Çıkış yap" düğmesi (QR zorunlu değilse)
}