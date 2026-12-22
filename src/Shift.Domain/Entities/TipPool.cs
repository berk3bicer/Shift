using Shift.Domain.Common;

namespace Shift.Domain.Entities;

// Bir dönemin bahşiş havuzu ve dağıtımı. Bordroya karışmaz; vergi ve SGK yönü mali müşavirindir.
public class TipPool : BaseEntity, ITenantEntity
{
    public Guid TenantId { get; set; }

    public Guid BranchId { get; set; }
    public Branch Branch { get; set; } = null!;
    public DateOnly From { get; set; }
    public DateOnly To { get; set; }          // dahil
    public decimal Amount { get; set; }
    public Guid CreatedByUserId { get; set; }
    public DateTime? PaidAt { get; set; }     // dolunca dağıtım kilitlenir

    public ICollection<TipShare> Shares { get; set; } = new List<TipShare>();
}

// Kişinin payı. Saat ve puan dağıtım anındaki değerdir; puantaj sonradan değişse de kayıt aynı kalır.
public class TipShare : BaseEntity, ITenantEntity
{
    public Guid TenantId { get; set; }

    public Guid PoolId { get; set; }
    public TipPool Pool { get; set; } = null!;
    public Guid UserId { get; set; }
    public User User { get; set; } = null!;
    public decimal Hours { get; set; }
    public decimal Points { get; set; }
    public decimal Amount { get; set; }
    public bool IsAdjusted { get; set; }      // saat ya da puan elle değiştirildi (kişi de görür)
}
