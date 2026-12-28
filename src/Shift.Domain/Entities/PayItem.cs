using Shift.Domain.Common;

namespace Shift.Domain.Entities;

// Avans, kesinti, ek ödeme. Satır silinmez, iptal edilir: kişinin parasıyla ilgili iz kalır.
public class PayItem : BaseEntity, ITenantEntity
{
    public Guid TenantId { get; set; }
    public Guid UserId { get; set; }
    public User User { get; set; } = null!;
    public PayItemKind Kind { get; set; }
    public decimal Amount { get; set; }
    public DateOnly Month { get; set; }        // ayın 1'i: hangi ayın hesabına yazılır
    public DateOnly GivenOn { get; set; }      // işlem günü
    public string? Note { get; set; }
    public string? Title { get; set; }         // yalnız ek ödemede: "Yol yardımı"
    public PayItemStatus Status { get; set; }
    public bool ByStaff { get; set; }          // personelin kendi avans talebi
    public Guid? DecidedByUserId { get; set; }
    public DateTime? DecidedAt { get; set; }
    public string? DecisionNote { get; set; }
    public Guid? GroupId { get; set; }         // taksitler
    public int PartNo { get; set; } = 1;
    public int PartCount { get; set; } = 1;
}

public enum PayItemKind
{
    Advance = 0,
    Deduction = 1,
    Bonus = 2
}

public enum PayItemStatus
{
    Requested = 0,
    Active = 1,
    Rejected = 2,
    Cancelled = 3
}
