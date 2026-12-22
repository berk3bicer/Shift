using Shift.Domain.Common;

namespace Shift.Domain.Entities;

// Kurucunun işletmeyle görüşme notu. İşletme bunu GÖRMEZ; yalnız yönetim ekranında okunur.
public class TenantNote : BaseEntity, ITenantEntity
{
    public Guid TenantId { get; set; }
    public Tenant Tenant { get; set; } = null!;

    public string Text { get; set; } = string.Empty;
    public string By { get; set; } = string.Empty; // yazanın e-postası
}
