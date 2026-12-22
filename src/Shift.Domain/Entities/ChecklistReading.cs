using Shift.Domain.Common;

namespace Shift.Domain.Entities;

// Sayı maddesine yazılan her ölçüm ayrı satırdır; maddenin işareti kaldırılsa ya da değer yeniden
// yazılsa da satır durur. Silen ya da değerini değiştiren uç yoktur (denetim kaydı).
public class ChecklistReading : BaseEntity, ITenantEntity
{
    public Guid TenantId { get; set; }

    public Guid ChecklistRunItemId { get; set; }
    public ChecklistRunItem ChecklistRunItem { get; set; } = null!;

    public decimal Value { get; set; }
    public bool IsOut { get; set; }            // ölçüldüğü anda sınır dışında mıydı
    public string? Correction { get; set; }    // sınır dışıysa ne yapıldığı; bir kez yazılır

    public Guid? UserId { get; set; }
    public User? User { get; set; }
}
