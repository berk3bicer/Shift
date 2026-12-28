using Shift.Domain.Common;

namespace Shift.Domain.Entities;

public enum StaffListKind { Entry = 0, Exit = 1 }

// İşletmenin işe giriş / çıkış listesi şablonu. Hiç düzenlenmediyse (Tenant.*ListEdited) önerilen liste geçerlidir.
public class StaffListTemplateItem : BaseEntity, ITenantEntity
{
    public Guid TenantId { get; set; }
    public StaffListKind Kind { get; set; }
    public string Title { get; set; } = string.Empty;
    public string? Note { get; set; }
    public int SortOrder { get; set; }
}

// Bir kişinin giriş ya da çıkış listesi; satırlar başlatılırken şablondan kopyalanır.
public class StaffList : BaseEntity, ITenantEntity
{
    public Guid TenantId { get; set; }
    public Guid UserId { get; set; }
    public User User { get; set; } = null!;
    public StaffListKind Kind { get; set; }
    public DateTime StartedAt { get; set; } = DateTime.UtcNow;
    public DateTime? ClosedAt { get; set; }
    public Guid? ClosedByUserId { get; set; }
    public User? ClosedByUser { get; set; }
    public DateOnly? LeavingOn { get; set; }   // çıkışta bilinen son gün

    public ICollection<StaffListStep> Steps { get; set; } = new List<StaffListStep>();
}

public class StaffListStep : BaseEntity, ITenantEntity
{
    public Guid TenantId { get; set; }
    public Guid StaffListId { get; set; }
    public StaffList StaffList { get; set; } = null!;
    public string Title { get; set; } = string.Empty;
    public string? Note { get; set; }
    public DateTime? DoneAt { get; set; }
    public Guid? DoneByUserId { get; set; }
    public User? DoneByUser { get; set; }
    public int SortOrder { get; set; }
}
