using Shift.Domain.Common;

namespace Shift.Domain.Entities;

// İşletme gideri. Kimsenin ücretine yazılmaz. Satır silinmez, iptal edilir.
public class Expense : BaseEntity, ITenantEntity
{
    public Guid TenantId { get; set; }
    public string Title { get; set; } = string.Empty;
    public decimal Amount { get; set; }
    public DateOnly SpentOn { get; set; }     // harcama günü
    public Guid? BranchId { get; set; }       // null = bütün işletme
    public Branch? Branch { get; set; }
    public string? Note { get; set; }
    public Guid CreatedByUserId { get; set; }
    public DateTime? CancelledAt { get; set; }
    public Guid? CancelledByUserId { get; set; }
}
