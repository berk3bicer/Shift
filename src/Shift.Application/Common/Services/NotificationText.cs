using Shift.Domain.Entities;

namespace Shift.Application.Common.Services;

// Push bildiriminin başlığı + tıklayınca açılacak adres. Hangi sayfanın açılacağı alıcının rolüne
// bağlı olduğundan seçim panelde yapılır (web/lib/notification-target.ts, /bildirim/[type]).
public static class NotificationText
{
    public static (string Title, string Url) For(NotificationType t) => (Title(t), $"/bildirim/{(int)t}");

    // Telefon kapalıysa push servisi bildirimi bu kadar bekletir. O anı anlatanlar sonradan yanıltır.
    public static TimeSpan KeepFor(NotificationType t) => t switch
    {
        NotificationType.LateClockIn or NotificationType.ShiftReminder or NotificationType.ForgotClockOut
            or NotificationType.NoShow or NotificationType.ChecklistDue or NotificationType.ChecklistMissed
            or NotificationType.BreakLong or NotificationType.BreakOverdue
            => TimeSpan.FromHours(2),
        _ => TimeSpan.FromDays(3)
    };

    private static string Title(NotificationType t) => t switch
    {
        NotificationType.ShiftPublished => "Vardiya programı yayınlandı",
        NotificationType.LateClockIn => "Geç giriş",
        NotificationType.TaskAssigned => "Görev atandı",
        NotificationType.TaskCompleted => "Görev tamamlandı",
        NotificationType.AnnouncementPosted => "Yeni duyuru",
        NotificationType.ShiftUpForGrabs => "Havuzda açık vardiya",
        NotificationType.ShiftPoolActionRequested => "Vardiya onayı bekliyor",
        NotificationType.ShiftTaken => "Vardiya dolduruldu",
        NotificationType.ShiftPoolApproved => "Vardiya talebin onaylandı",
        NotificationType.ShiftPoolRejected => "Vardiya talebin reddedildi",
        NotificationType.TimeOffRequested => "İzin talebi",
        NotificationType.TimeOffApproved => "İzin onaylandı",
        NotificationType.TimeOffRejected => "İzin reddedildi",
        NotificationType.ShiftChanged => "Vardiyan güncellendi",
        NotificationType.ShiftCancelled => "Vardiyan iptal edildi",
        NotificationType.ClockApproved => "Geç giriş / erken çıkış onaylandı",
        NotificationType.ClockCorrected => "Puantaj kaydın düzeltildi",
        NotificationType.OvertimeApproved => "Fazla mesai onaylandı",
        NotificationType.PayrollClosed => "Bordro dönemin kapandı",
        NotificationType.PositionChanged => "Pozisyonun değişti",
        NotificationType.StaffJoined => "Yeni ekip üyesi katıldı",
        NotificationType.ShiftReminder => "Vardiyan yaklaşıyor",
        NotificationType.ForgotClockOut => "Çıkış yapılmadı",
        NotificationType.NoShow => "Giriş yapılmadı",
        NotificationType.ShiftNoteAdded => "Vardiya defterine yeni not",
        NotificationType.AvailabilitySubmitted => "Müsaitlik onayı bekliyor",
        NotificationType.ChecklistCompleted => "Kontrol listesi tamamlandı",
        NotificationType.TradeRequested => "Vardiya takası önerildi",
        NotificationType.TradeNeedsApproval => "Takas onayı bekliyor",
        NotificationType.TradeApproved => "Vardiya takası onaylandı",
        NotificationType.TradeRejected => "Vardiya takası sonuçlandı",
        NotificationType.AvailabilityApproved => "Müsaitliğin onaylandı",
        NotificationType.AvailabilityRejected => "Müsaitliğin onaylanmadı",
        NotificationType.PublishReminder => "Plan yayınlanmadı",
        NotificationType.CoverRequested => "Vardiyaya gelebilir misin?",
        NotificationType.CoverAnswered => "Yerine kişi arama",
        NotificationType.ChecklistDue => "Kontrol listeni bitir",
        NotificationType.ChecklistMissed => "Kontrol listesi bitmedi",
        NotificationType.LimitExceeded => "Ölçüm sınır dışında",
        NotificationType.ThanksReceived => "Teşekkür aldın",
        NotificationType.ThanksReminder => "Ekibine teşekkür et",
        NotificationType.TrainingReady => "Göstermeye hazır",
        NotificationType.TrainingApproved => "Yeni bir iş öğrendin",
        NotificationType.DocumentExpiring => "Belgenin süresi doluyor",
        NotificationType.TipShared => "Bahşiş payın hazır",
        NotificationType.TimeOffCancelled => "İzin iptal edildi",
        NotificationType.ClockRequested => "Kod okutulmadan giriş-çıkış",
        NotificationType.ClockRequestDecided => "Giriş-çıkış isteğin",
        NotificationType.LateLeft => "Geç çıkış onayı bekliyor",
        NotificationType.LateLeaveDecided => "Geç çıkışın",
        NotificationType.AdvanceRequested => "Avans talebi",
        NotificationType.AdvanceDecided => "Avans talebin",
        NotificationType.PayItemAdded => "Hesabına işlendi",
        NotificationType.TimesheetSent => "Saatlerini kontrol et",
        NotificationType.TimesheetDisputed => "Saatlere itiraz var",
        NotificationType.BreakRequested => "Mola onayı bekliyor",
        NotificationType.BreakDecided => "Molan",
        NotificationType.BreakLong => "Moladan döndün mü?",
        NotificationType.DocumentSubmitted => "Belge geldi",
        NotificationType.DocumentAccepted => "Belgen kabul edildi",
        NotificationType.DocumentRejected => "Belgen geri çevrildi",
        NotificationType.ShiftOffered => "Vardiya havuza bırakıldı",
        NotificationType.BreakOverdue => "Moladan dönüş gecikti",
        NotificationType.StockLow => "Stok azaldı",
        _ => "Yeni bildirim"
    };
}
