using Shift.Domain.Common;

namespace Shift.Domain.Entities;

// Personele gönderilen aylık puantajın onayı. Yeniden gönderim yeni satırdır; eskiler kanıt olarak durur.
public class TimesheetApproval : BaseEntity, ITenantEntity
{
    public Guid TenantId { get; set; }
    public Guid UserId { get; set; }
    public User User { get; set; } = null!;
    public DateOnly Month { get; set; }
    public DateTime SentAt { get; set; }
    public Guid SentByUserId { get; set; }
    public string Fingerprint { get; set; } = string.Empty;   // gönderildiği andaki saatlerin özeti (TimesheetApprovals)
    public decimal TotalHours { get; set; }
    public TimesheetStatus Status { get; set; }
    public DateTime? RespondedAt { get; set; }
    public string? Note { get; set; }
    public DateOnly? DisputedDay { get; set; }
}

public enum TimesheetStatus
{
    Waiting = 0,
    Approved = 1,
    Disputed = 2
}
