using Shift.Domain.Common;

namespace Shift.Domain.Entities;

// Sık verilen görevin kalıbı (işletmenin ortak listesi). Görevden bağımsız kopyadır; kişi ve tarih tutmaz.
public class FavoriteTask : BaseEntity, ITenantEntity
{
    public Guid TenantId { get; set; }

    public string Title { get; set; } = null!;
    public string? Description { get; set; }
    public TaskPriority Priority { get; set; } = TaskPriority.Medium;
    public TaskCategory Category { get; set; }
    public bool RequiresPhoto { get; set; }

    public Guid? AssignedPositionId { get; set; }
    public Position? AssignedPosition { get; set; }

    public int SortOrder { get; set; }
}
