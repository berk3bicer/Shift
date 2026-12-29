using Shift.Domain.Common;

namespace Shift.Domain.Entities;

public enum ConsentSource
{
    Register = 0,  // işletme sahibi kaydolurken
    Invite = 1,    // personel davetini kabul ederken
    Push = 2,      // telefon bildirimi için ayrı açık rıza (yurt dışı bildirim servisi); metin sürümü kayıtta
    PushWithdrawn = 3  // telefon bildirimini kapatarak rızayı geri çekme
}

// KVKK metninin okunduğunun kanıtı: kim, ne zaman (CreatedAt), hangi sürüm, nereden.
// Register kaydı, aynı sürümdeki kullanım koşullarının kabulünü de gösterir: ikisi olmadan kayıt açılmaz.
// Yalnız eklenir, değiştirilmez; kişinin bilgileri ya da işletme silinirse onunla birlikte gider.
public class ConsentRecord : BaseEntity, ITenantEntity
{
    public Guid TenantId { get; set; }

    public Guid UserId { get; set; }
    public User User { get; set; } = null!;

    public string TextVersion { get; set; } = string.Empty;
    public ConsentSource Source { get; set; }
    public string? IpAddress { get; set; } // IPv6'da /64 bloğu
}
