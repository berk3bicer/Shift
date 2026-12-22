using Shift.Domain.Common;

namespace Shift.Domain.Entities;

// Vardiya nabzı: çıkıştan sonra "vardiyan nasıl geçti?" cevabı. Vardiya başına bir satır, zorunlu değil.
// İsimsiz DEĞİLDİR (küçük ekipte isimsizlik tutmaz); kimin göreceği sorulurken adıyla yazılır.
public class ShiftPulse : BaseEntity, ITenantEntity
{
    public Guid TenantId { get; set; }

    public Guid BranchId { get; set; }
    public Branch Branch { get; set; } = null!;

    public Guid UserId { get; set; }
    public User User { get; set; } = null!;

    public Guid TimeClockId { get; set; }
    public TimeClock TimeClock { get; set; } = null!;

    public DateOnly WorkDate { get; set; }   // vardiyanın başladığı gün (gece kapanışı önceki günündür)

    public int Score { get; set; }           // 1 çok zor … 5 çok iyi
    public string? Comment { get; set; }

    public bool OwnerOnly { get; set; }      // şube yöneticisi görmez, varlığı da söylenmez
}
