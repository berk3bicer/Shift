using Shift.Domain.Common;

namespace Shift.Domain.Entities;

// Bir kullanıcının bir cihazına/tarayıcısına bağlı web push aboneliği. Bildirim kaydı
// oluştuğunda abonelikteki endpoint'e şifreli push gönderilir (kilitli telefonda ses/titreşim).
// Kullanıcı başına birden çok cihaz olabilir; endpoint tekildir.
public class PushSubscription : BaseEntity, ITenantEntity
{
    public Guid TenantId { get; set; }
    public Guid UserId { get; set; }
    public string Endpoint { get; set; } = null!;
    public string P256dh { get; set; } = null!;
    public string Auth { get; set; } = null!;
    public string? UserAgent { get; set; }
}
