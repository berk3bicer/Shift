using Shift.Domain.Common;

namespace Shift.Domain.Entities;

public enum ConsentSource
{
    Register = 0,  // işletme sahibi kaydolurken
    Invite = 1     // personel davetini kabul ederken
}

// KVKK metninin onaylandığının kanıtı: kim, ne zaman (CreatedAt), hangi sürüm, nereden.
// Yalnız eklenir; değiştiren ya da silen bir uç yoktur.
public class ConsentRecord : BaseEntity, ITenantEntity
{
    public Guid TenantId { get; set; }

    public Guid UserId { get; set; }
    public User User { get; set; } = null!;

    public string TextVersion { get; set; } = string.Empty;
    public ConsentSource Source { get; set; }
    public string? IpAddress { get; set; } // IPv6'da /64 bloğu
}
