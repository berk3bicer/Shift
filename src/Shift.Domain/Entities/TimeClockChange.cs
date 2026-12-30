using Shift.Domain.Common;

namespace Shift.Domain.Entities;

public enum TimeClockChangeKind
{
    Added = 0,
    Corrected = 1,
    RequestApproved = 2,
    RequestRejected = 3,
    LateLeaveApproved = 4,
    LateLeaveRejected = 5,
    LateInApproved = 6,
    EarlyOutApproved = 7,
    ApprovalRemoved = 8,
    BreakAdded = 9,
    BreakCorrected = 10,
    BreakDeleted = 11
}

// Bir puantaj kaydında yöneticinin yaptığı her değişiklik; yalnız eklenir. Ne zaman: CreatedAt.
// Saatler TimeClock ile aynı eksendedir (işletme duvar saati); mola satırlarında molanın saatleridir.
public class TimeClockChange : BaseEntity, ITenantEntity
{
    public Guid TenantId { get; set; }
    public Guid TimeClockId { get; set; }
    public Guid UserId { get; set; } // kaydın sahibi
    public TimeClockChangeKind Kind { get; set; }
    public Guid? ByUserId { get; set; }
    public DateTime? FromIn { get; set; }
    public DateTime? FromOut { get; set; }
    public DateTime? ToIn { get; set; }
    public DateTime? ToOut { get; set; }
    public string? Note { get; set; }
}
