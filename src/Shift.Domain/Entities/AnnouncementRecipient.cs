using Shift.Domain.Common;

namespace Shift.Domain.Entities;

// Duyurunun gittiği kişi ve okuduğu an (Duyurular sayfasında açınca dolar). Yazanın satırı olmaz.
// Güne özel duyuruyu (Announcement.WorkDay) kimin göreceği de buradan bilinir.
public class AnnouncementRecipient : BaseEntity, ITenantEntity
{
    public Guid TenantId { get; set; }

    public Guid AnnouncementId { get; set; }
    public Announcement Announcement { get; set; } = null!;

    public Guid UserId { get; set; }
    public User User { get; set; } = null!;

    public DateTime? ReadAt { get; set; }
}
