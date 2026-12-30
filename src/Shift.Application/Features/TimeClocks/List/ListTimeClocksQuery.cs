using Shift.Application.Common.Services.Overtime;
using MediatR;

namespace Shift.Application.Features.TimeClocks.List;

// Puantaj listesi. İki kullanım:
//   mine=true  → personel kendi giriş-çıkış geçmişini görür (BranchId yok sayılır)
//   mine=false → yönetici bir şubenin tüm puantajını görür (BranchId ile filtrelenir)
// Tarih aralığı opsiyonel; verilmezse tüm geçmiş döner.
public record ListTimeClocksQuery(
    bool Mine,
    Guid? BranchId,
    DateTime? From,
    DateTime? To,
    bool WithOpen = false, // aralıktan önce açılıp çıkışı unutulmuş ya da karar bekleyen kayıtlar da gelsin
    bool WithRejected = false, // reddedilen girişler de gelsin (yalnız Puantaj ekranı)
    bool PendingOnly = false // yalnız karar bekleyenler: kodsuz giriş-çıkış ve geç çıkış
) : IRequest<IReadOnlyList<TimeClockDto>>;

// Listede dönen kayıt. Kullanıcı adını da içerir (yönetici görünümünde
// "kim" bilgisi lazım). WorkedMinutes açık kayıtta null (henüz çıkış yok).
public record TimeClockDto(
    Guid Id,
    Guid UserId,
    string UserFullName,
    Guid BranchId,
    DateTime CheckInTime,
    DateTime? CheckOutTime,
    string Method,
    bool IsLate,
    double? WorkedMinutes,
    DateTime? ScheduledStart,
    DateTime? ScheduledEnd,
    bool LateApproved,
    bool EarlyLeaveApproved,
    // Bordroya esas süre (tolerans + onay uygulanmış). Açık kayıtta null.
    double? PaidMinutes,
    // Yönetici düzeltmesi (denetim): düzeltildiyse neden + orijinal saatler.
    bool Corrected,
    string? CorrectionNote,
    DateTime? OriginalCheckInTime,
    DateTime? OriginalCheckOutTime,
    int BreakMinutes,
    // Çıkışın yöntemi (açık ya da eski kayıtta null) ve okutulan kodu panelden açan kişi.
    string? CheckOutMethod,
    Guid? CodeUserId,
    string? CodeUserName,
    Guid? CheckOutCodeUserId,
    string? CheckOutCodeUserName,
    // Kod okutulmadan yapıldı, karar bekliyor.
    bool CheckInPending,
    bool CheckOutPending,
    string? RequestNote,
    bool Rejected,
    string? RejectNote,
    // Geç çıkış: planın bittiği an (null: kural işlemedi), karar (null: bekliyor) ve eklenmeme nedeni.
    DateTime? LateLeaveFrom,
    bool? LateLeaveApproved,
    string? LateLeaveNote,
    IReadOnlyList<ClockBreakDto> Breaks,
    // Geçmişinde en az bir değişiklik var.
    bool HasHistory,
    // Giriş ile çıkış arasından sayılan süreye giden adımlar; fark yoksa boş.
    IReadOnlyList<PaidStep> Steps
);

// Waiting: onay bekleyen mola isteği (henüz başlamadı). EndPending: dönüş onay bekliyor.
public record ClockBreakDto(
    Guid Id,
    DateTime? RequestedAt,
    DateTime? StartTime,
    DateTime? EndTime,
    string StartMethod,
    string? EndMethod,
    bool EndPending,
    bool Waiting,
    string? RequestNote,
    bool Rejected,
    string? RejectNote,
    bool Corrected,
    string? CorrectionNote,
    // Seçilen türün molaya yazılan kopyası; DeductedMinutes bu molanın fiilen düşen dakikası.
    Guid? TypeId,
    string TypeName,
    int PlannedMinutes,
    Shift.Domain.Entities.BreakDeduction Deduction,
    int DeductedMinutes
);