using Shift.Domain.Common;

namespace Shift.Domain.Entities;

// İzin defterinin elle yazılan satırları. Yıllık hak ve kullanılan izin burada TUTULMAZ,
// işe giriş tarihinden ve onaylı izinlerden hesaplanır.
public class LeaveEntry : BaseEntity, ITenantEntity
{
    public Guid TenantId { get; set; }
    public Guid UserId { get; set; }
    public User User { get; set; } = null!;
    public LeaveEntryKind Kind { get; set; }
    public DateOnly Date { get; set; }
    public decimal Days { get; set; }          // Adjustment eksi olabilir
    public string? Note { get; set; }
    public Guid CreatedByUserId { get; set; }
}

public enum LeaveEntryKind
{
    Opening = 0,     // o gün itibarıyla kalan izin (kişi başına tek)
    Adjustment = 1
}
