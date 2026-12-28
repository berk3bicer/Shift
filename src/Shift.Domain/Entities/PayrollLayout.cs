using Shift.Domain.Common;

namespace Shift.Domain.Entities;

// Müşavirin dosya düzeni: hangi sütuna ne yazıldığı. Dosyanın kendisi ve hücreleri SAKLANMAZ.
public class PayrollLayout : BaseEntity, ITenantEntity
{
    public Guid TenantId { get; set; }
    public string Name { get; set; } = string.Empty;
    public string HeaderKey { get; set; } = string.Empty;   // başlıkların özeti (SHA-256)
    public string Settings { get; set; } = "{}";            // jsonb
}
