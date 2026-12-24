using Shift.Domain.Common;

namespace Shift.Domain.Entities;

// Şube ekranı: dükkânda duran, yalnız giriş-çıkış kodunu gösteren tablet ya da bilgisayar.
// Yönetici bir kez kurar, sonra oturum istemeden açılır. Cihazdaki anahtarın yalnız özeti saklanır;
// satır silinince o cihaz kod gösteremez.
public class ClockScreen : BaseEntity, ITenantEntity
{
    public Guid TenantId { get; set; }

    public Guid BranchId { get; set; }
    public Branch Branch { get; set; } = null!;

    // Yöneticinin verdiği ad ("Kasa tableti").
    public string Name { get; set; } = null!;

    public string TokenHash { get; set; } = null!;

    // Kuran kişi. FK yok: hesabı silinse de ekran çalışır.
    public Guid CreatedByUserId { get; set; }

    // Ekran en son ne zaman kod istedi (UTC). "Kapalı kalmış" cihaz listeden anlaşılsın.
    public DateTime? LastSeenAt { get; set; }
}
