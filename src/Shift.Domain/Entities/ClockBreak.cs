using Shift.Domain.Common;

namespace Shift.Domain.Entities;

// Bir giriş kaydının içindeki mola. Saatler TimeClock ile aynı eksendedir (işletme duvar saati).
// Bekleyen istek: StartTime boş, reddedilmemiş. Sürüyor: StartTime dolu, EndTime boş.
// Bir kayıtta aynı anda tek bekleyen ya da süren mola olur.
public class ClockBreak : BaseEntity, ITenantEntity
{
    public Guid TenantId { get; set; }
    public Guid TimeClockId { get; set; }
    public Guid UserId { get; set; }

    // Onaya düşen isteğin yazıldığı an; mola onaylandığı anda başlar.
    public DateTime? RequestedAt { get; set; }
    public DateTime? StartTime { get; set; }
    public DateTime? EndTime { get; set; }

    // Molaya çıkarken seçilen türün o anki kopyası: tür sonradan değişse de bu mola değişmez.
    // Deduction'ı yönetici bu mola için ayrıca değiştirebilir.
    public Guid? BreakTypeId { get; set; }
    public string TypeName { get; set; } = string.Empty;
    public int PlannedMinutes { get; set; }
    public BreakDeduction Deduction { get; set; }

    public ClockMethod StartMethod { get; set; }
    public ClockMethod? EndMethod { get; set; }
    public Guid? StartCodeUserId { get; set; }
    public Guid? EndCodeUserId { get; set; }

    // Dönüş kod okutulmadan yazıldı (ya da hiç yazılmadan çıkış yapıldı), karar bekliyor.
    public bool EndPending { get; set; }
    public string? RequestNote { get; set; }
    public Guid? DecidedByUserId { get; set; }
    public DateTime? RejectedAt { get; set; }
    public string? RejectNote { get; set; }

    public Guid? CorrectedByUserId { get; set; }
    public DateTime? CorrectedAt { get; set; }
    public string? CorrectionNote { get; set; }
}
