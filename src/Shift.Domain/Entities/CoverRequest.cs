using Shift.Domain.Common;

namespace Shift.Domain.Entities;

// "Yerine bul": yönetici, birinin gelemeyeceği (ya da açık kalan) yayındaki vardiyayı seçtiği
// kişilere sorar. İlk "gelirim" diyen vardiyayı alır; soran zaten yönetici olduğu için ayrıca onay
// istenmez. Kimse kabul etmezse vardiya olduğu gibi kalır.
public class CoverRequest : BaseEntity, ITenantEntity
{
    public Guid TenantId { get; set; }
    public Guid ShiftId { get; set; }
    public Shift Shift { get; set; } = null!;

    // Sorulduğu andaki hal. Vardiya bu arada başkasına geçer ya da saati değişirse talep geçersizdir:
    // kimse kabul etmediği bir saate yazılmasın.
    public Guid? FromUserId { get; set; }
    public DateTime StartTime { get; set; }
    public DateTime EndTime { get; set; }

    public string? Note { get; set; }
    public Guid CreatedByUserId { get; set; }
    public CoverStatus Status { get; set; } = CoverStatus.Open;
    public List<CoverOffer> Offers { get; set; } = [];
}

public class CoverOffer : BaseEntity, ITenantEntity
{
    public Guid TenantId { get; set; }
    public Guid RequestId { get; set; }
    public CoverRequest Request { get; set; } = null!;
    public Guid UserId { get; set; }
    public CoverAnswer Answer { get; set; } = CoverAnswer.Waiting;

    // Sıkı denetimde yöneticinin bu kişiye sorarken gördüğü kanun uyarıları (LaborRule bitleri).
    // Kabul anında yeni bir sınır aşımı çıkarsa vardiya kendiliğinden verilmez.
    public int KnownRules { get; set; }
}

public enum CoverStatus { Open = 0, Filled = 1, Cancelled = 2 }

public enum CoverAnswer { Waiting = 0, Accepted = 1, Declined = 2 }
