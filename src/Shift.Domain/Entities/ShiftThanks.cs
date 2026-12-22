using Shift.Domain.Common;

namespace Shift.Domain.Entities;

// Takdir: yöneticinin bir günün emeğine yazdığı kısa teşekkür. Kişiye gider, ekibe duyurulmaz.
public class ShiftThanks : BaseEntity, ITenantEntity
{
    public Guid TenantId { get; set; }

    public Guid BranchId { get; set; }
    public Branch Branch { get; set; } = null!;

    public Guid FromUserId { get; set; }
    public User FromUser { get; set; } = null!;

    public Guid ToUserId { get; set; }
    public User ToUser { get; set; } = null!;

    public DateOnly WorkDate { get; set; }   // hangi günün emeği
    public string Message { get; set; } = string.Empty;
}
