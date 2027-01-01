using Shift.Domain.Common;

namespace Shift.Domain.Entities;

// Kullanıcıya gönderilen KALICI bildirim kaydı (inbox / bildirim merkezi).
// Gerçek-zamanlı push (SignalR/FCM) bunun ÜSTÜNE gelir — önce kayıt kalıcı olmalı
// ki kullanıcı sonradan açıp görebilsin. Spec: "Bildirim merkezi (Inbox)".
public class Notification : BaseEntity, ITenantEntity
{
    public Guid TenantId { get; set; }

    // Bildirimi alan kullanıcı.
    public Guid UserId { get; set; }
    public User User { get; set; } = null!;

    public NotificationType Type { get; set; }

    // Kullanıcıya gösterilecek metin. ("Haftalık programınız yayınlandı." gibi)
    public string Message { get; set; } = null!;

    // Bildirimin işaret ettiği kaydın id'si (opsiyonel).
    // Örn: yayınlanan vardiyanın id'si → frontend "tıkla, vardiyaya git" yapar.
    // Tipi Type'a göre yorumlanır (polimorfik referans).
    public Guid? RelatedEntityId { get; set; }

    // Olayın geçtiği şube (vardiya, giriş, görev...). Birden çok şubesi olan alıcı bildirime dokununca
    // bu şube açılır. Şubesi olmayan olayda (izin, bordro, bütün şubelere duyuru) boştur.
    public Guid? BranchId { get; set; }

    public bool IsRead { get; set; } = false;

    // Kişi sildi: satır durur (otomatik hatırlatma yeniden gitmesin), listede ve sayaçta görünmez.
    public DateTime? DismissedAt { get; set; }
}

// Bildirim tipleri. Şimdilik tek tip; her yeni olay buraya eklenir
// (izin onaylandı, görev atandı, stok uyarısı...). Spec'teki olay→bildirim tablosu.
public enum NotificationType
{
    ShiftPublished = 0,  // Vardiya/program yayınlandı
    LateClockIn = 1,     // Personel vardiyasına geç giriş yaptı
    TaskAssigned = 2,    // Sana (veya pozisyonuna) bir görev atandı
    TaskCompleted = 3,   // Atadığın görev tamamlandı (atayana/oluşturana gider)
    AnnouncementPosted = 4,  // Sana yönelik bir duyuru yayınlandı
    ShiftUpForGrabs = 5,          // Havuza yeni açık vardiya düştü (uygun pozisyondaki personele)
    ShiftPoolActionRequested = 6, // Give/Take onay bekliyor (yöneticiye — aksiyon gerekir)
    ShiftTaken = 7,               // Bir vardiya havuzdan dolduruldu (yöneticiye — bilgi amaçlı)
    ShiftPoolApproved = 8,        // Havuz talebin onaylandı (talep edene)
    ShiftPoolRejected = 9,        // Havuz talebin reddedildi (talep edene)
    TimeOffRequested = 10,        // Personel izin talebi oluşturdu (yöneticiye — aksiyon gerekir)
    TimeOffApproved = 11,         // İzin talebin onaylandı (talep eden personele)
    TimeOffRejected = 12,         // İzin talebin reddedildi (talep eden personele)
    ShiftChanged = 13,            // Vardiyan güncellendi / sana atandı (personele)
    ShiftCancelled = 14,          // Vardiyan iptal edildi / başkasına verildi (personele)
    ClockApproved = 15,           // Geç giriş / erken çıkış onaylandı (personele)
    ClockCorrected = 16,          // Puantaj kaydın yönetici tarafından düzeltildi (personele)
    OvertimeApproved = 17,        // Haftalık fazla mesain onaylandı (personele)
    PayrollClosed = 18,           // Bordro dönemin kapandı (personele)
    PositionChanged = 19,         // Pozisyonun değişti (personele)
    StaffJoined = 20,             // Davetli personel hesabını etkinleştirdi (yöneticiye)
    ShiftReminder = 21,           // Vardiyan yaklaşıyor (personele, otomatik)
    ForgotClockOut = 22,          // Vardiya bitti, çıkış yapılmadı (personele + yöneticiye, otomatik)
    NoShow = 23,                  // Vardiya başladı, giriş yok (yöneticiye, otomatik)
    ShiftNoteAdded = 24,          // Vardiya defterine not düştü (yöneticiye)
    AvailabilitySubmitted = 25,   // Personel müsait olmadığı saatleri bildirdi (yöneticiye — aksiyon gerekir)
    ChecklistCompleted = 26,      // Kontrol listesi tamamlandı (yöneticiye)
    TradeRequested = 27,          // Sana vardiya takası önerildi (karşı personele)
    TradeNeedsApproval = 28,      // Takas iki tarafça kabul edildi, onayın gerekiyor (yöneticiye)
    TradeApproved = 29,           // Takas onaylandı, vardiyalar değişti (iki personele)
    TradeRejected = 30,           // Takas reddedildi / vazgeçildi (ilgili personele)
    AvailabilityApproved = 31,    // Müsait olmadığın saatler müsaitliğe yazıldı (personele)
    AvailabilityRejected = 32,    // Müsait olmadığın saatler onaylanmadı (personele)
    PublishReminder = 33,         // Yaklaşan haftanın planı yayınlanmadı (yöneticiye, otomatik)
    CoverRequested = 34,          // Bir vardiyaya gelip gelemeyeceğin soruluyor (personele)
    CoverAnswered = 35,           // Yerine aranan vardiya doldu ya da kimse gelemiyor (sorana + yöneticiye)
    ChecklistDue = 36,            // Sana düşen kontrol listesi bitmek üzere (personele, otomatik)
    ChecklistMissed = 37,         // Kontrol listesi saatinde bitmedi (yöneticiye, otomatik)
    LimitExceeded = 38,           // Ölçüm işletmenin koyduğu sınırın dışında (yöneticiye)
    ThanksReceived = 39,          // Yöneticin emeğine teşekkür etti (personele)
    ThanksReminder = 40,          // Bu hafta kimseye teşekkür edilmedi (yöneticiye, otomatik)
    TrainingReady = 41,           // Ekipten biri öğrendiği işi göstermeye hazır (yönetici ve kıdemliye)
    TrainingApproved = 42,        // Öğrendiğin iş onaylandı (personele)
    DocumentExpiring = 43,        // Belgenin süresi doluyor (sahibe ve belgenin sahibine, otomatik)
    TipShared = 44,               // Bahşiş payın hazır (personele)
    TimeOffCancelled = 45,        // Onaylı iznin iptal edildi (personele)
    ClockRequested = 46,          // Kod okutulmadan giriş/çıkış yapıldı (yöneticiye — aksiyon gerekir)
    ClockRequestDecided = 47,     // Kodsuz girişin/çıkışın onaylandı ya da reddedildi (personele)
    LateLeft = 48,                // Vardiyasından geç çıktı, fazla süre karar bekliyor (yöneticiye — aksiyon gerekir)
    LateLeaveDecided = 49,        // Geç çıkışındaki fazla süre ücretine eklendi ya da eklenmedi (personele)
    AdvanceRequested = 50,        // Personel avans istiyor (sahibe — aksiyon gerekir)
    AdvanceDecided = 51,          // Avans talebin yanıtlandı (personele)
    PayItemAdded = 52,            // Hesabına avans/kesinti/ek ödeme işlendi ya da iptal edildi (personele)
    TimesheetSent = 53,           // Aylık saatlerini kontrol et (personele)
    TimesheetDisputed = 54,       // Saatlere itiraz var (yöneticiye — aksiyon gerekir)
    BreakRequested = 55,          // Mola isteği ya da moladan dönüş onay bekliyor (yöneticiye — aksiyon gerekir)
    BreakDecided = 56,            // Mola isteğin ya da dönüşün yanıtlandı (personele)
    BreakLong = 57,               // Molan 60 dakikayı geçti (personele, otomatik)
    DocumentSubmitted = 58,       // Personel belge gönderdi (yetkiliye — aksiyon gerekir)
    DocumentAccepted = 59,        // Gönderdiğin belge kabul edildi (personele)
    DocumentRejected = 60,        // Gönderdiğin belge geri çevrildi (personele)
    ShiftOffered = 61,            // Bir vardiya onaysız modda havuza bırakıldı (yöneticiye, açıklamasıyla)
    BreakOverdue = 62,            // Mola süresi doldu, personel dönmedi (yöneticiye, otomatik)
    StockLow = 63                 // Ürün uyarı sınırına indi ya da bitti (stoğa bakanlara)
}