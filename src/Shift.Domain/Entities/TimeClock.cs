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
    // Sorgu süzgecinin adı: reddedilen girişler (RejectedAt) hesap ve listelere karışmaz.
    public const string RejectedFilter = "Rejected";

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

    // Giriş ve çıkış hangi yöntemle yapıldı. Çıkış null: henüz çıkılmadı ya da ayrı tutulmadan önceki kayıt.
    public ClockMethod Method { get; set; }
    public ClockMethod? CheckOutMethod { get; set; }

    // Okutulan kodu panelden kim açtı (Method = QR). Şube ekranında ve bilinmeyen eski kayıtta null.
    public Guid? CodeUserId { get; set; }
    public Guid? CheckOutCodeUserId { get; set; }

    // ── Kod okutulmadan giriş/çıkış (ekran kapalı, kamera bozuk) ──
    // Saat o an sunucuda yazılır, üstü onaylayana ya da düzeltene kadar bekler. Beklerken saatler
    // sayılır ama dönem kapanmaz.
    public bool CheckInPending { get; set; } = false;
    public bool CheckOutPending { get; set; } = false;
    public string? RequestNote { get; set; }

    // Reddedilen giriş silinmez; süzgeç onu bütün hesap ve listelerden çıkarır, yalnız Puantaj gösterir.
    public DateTime? RejectedAt { get; set; }
    public Guid? RejectedByUserId { get; set; }
    public string? RejectNote { get; set; }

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

    // ── Geç çıkış ──
    // LateLeaveFrom: planın bittiği an. Doluysa sonrası karar ister ve onaylanmadıkça ücrete girmez;
    // boşsa kural işlemedi (zamanında çıktı, vardiyası yok ya da kuraldan önceki kayıt).
    // LateLeaveApproved: null karar bekliyor, true ücrete girer, false girmez (nedeni LateLeaveNote).
    public DateTime? LateLeaveFrom { get; set; }
    public bool? LateLeaveApproved { get; set; }
    public string? LateLeaveNote { get; set; }

    // ── Yönetici düzeltmesi (denetim izi) ──
    // Unutulan çıkış / yanlış giriş saatini yönetici düzeltir. İlk düzeltmede orijinal saatler
    // saklanır, neden zorunlu; kim/ne zaman kayıtlıdır.
    public DateTime? OriginalCheckInTime { get; set; }
    public DateTime? OriginalCheckOutTime { get; set; }
    public Guid? CorrectedByUserId { get; set; }
    public DateTime? CorrectedAt { get; set; }
    public string? CorrectionNote { get; set; }

    public ICollection<ClockBreak> Breaks { get; } = [];
}

// Giriş-çıkış yöntemi. İstemci yalnız QR, Manual ve Request diyebilir; Screen'i kodun kendisi söyler.
public enum ClockMethod
{
    QR = 0,      // Panelden açılan kod okutuldu
    PIN = 1,     // Kullanılmıyor
    Manual = 2,  // "Giriş yap / Çıkış yap" düğmesi (QR zorunlu değilse)
    Screen = 3,  // Şube ekranındaki kod okutuldu
    Request = 4, // "Kodu okutamıyorum": kod okutulmadan, onaya düşer
    Added = 5,   // Yönetici sonradan ekledi
    Offline = 6,   // İnternet yokken telefonda yazıldı, sonra gönderildi: onaya düşer
    OfflineQr = 7  // Aynısı, kod okutuldu: saat kodun imzalı saati, yine onaya düşer
}