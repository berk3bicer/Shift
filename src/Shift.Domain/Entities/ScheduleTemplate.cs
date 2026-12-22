using Shift.Domain.Common;

namespace Shift.Domain.Entities;

// Kayıtlı hafta düzeni ("Kış haftası", "Bayram haftası"). Bir şubeye aittir; uygulanınca
// seçilen haftaya taslak vardiyalar açar. Tarihli not taşımaz: vardiya notu o güne özeldir.
public class ScheduleTemplate : BaseEntity, ITenantEntity
{
    public Guid TenantId { get; set; }
    public Guid BranchId { get; set; }
    public string Name { get; set; } = string.Empty;
    public ICollection<ScheduleTemplateItem> Items { get; set; } = new List<ScheduleTemplateItem>();
}

public class ScheduleTemplateItem : BaseEntity, ITenantEntity
{
    public Guid TenantId { get; set; }
    public Guid TemplateId { get; set; }

    public int Day { get; set; }               // 0 = Pazartesi … 6 = Pazar
    public TimeOnly StartTime { get; set; }
    public int Minutes { get; set; }           // süre; gece yarısını aşan vardiyada da sorunsuz
    public Guid PositionId { get; set; }
    public Guid? UserId { get; set; }          // null = açık vardiya
}
