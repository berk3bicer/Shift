using MediatR;
using Shift.Application.Features.OvertimeSettings.Get;

namespace Shift.Application.Features.OvertimeSettings.Update;

// İşletmenin mesai ayarlarını günceller. Tüm alanlar tek seferde gönderilir
// (kısmi güncelleme değil — ayar ekranı hepsini bir arada gösterir/kaydeder).
// Saat alanları string ("20:00") gelir; handler TimeOnly'ye parse eder.
public record UpdateOvertimeSettingsCommand(
    decimal WeeklyOvertimeThresholdHours,
    decimal OvertimeMultiplier,
    decimal NightMultiplier,
    string NightStart,
    string NightEnd,
    decimal WeekendMultiplier,
    decimal HolidayMultiplier,
    int LateGraceMinutes,
    int EarlyLeaveGraceMinutes,
    bool RequireQrClock,
    int ClockRoundingMinutes,
    decimal AutoBreakAfterHours,
    int AutoBreakMinutes,
    bool RequireOvertimeApproval,
    bool PremiumOnlyAffectedHours,
    // Varsayılanlı: telefonda eski sürümü açık kalan panel bu alanları göndermez, kural sessizce kapanmasın.
    bool RequireLateLeaveApproval = true,
    int LateLeaveGraceMinutes = 15
) : IRequest<OvertimeSettingsDto>;