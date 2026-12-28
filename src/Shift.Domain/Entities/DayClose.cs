using Shift.Domain.Common;

namespace Shift.Domain.Entities;

// Bir şubenin bir gününün kapanışı. Hiçbir kaydı kilitlemez; yeniden açılırsa satır silinir.
public class DayClose : BaseEntity, ITenantEntity
{
    public Guid TenantId { get; set; }

    public Guid BranchId { get; set; }
    public Branch Branch { get; set; } = null!;
    public DateOnly Date { get; set; }          // iş günü

    public Guid? ClosedByUserId { get; set; }
    public User? ClosedByUser { get; set; }
    public DateTime ClosedAt { get; set; }      // gerçek an (UTC)

    public string? Note { get; set; }
    public int CarriedCount { get; set; }       // ertesi güne taşınan görev sayısı

    // Kapanış anındaki maddeler (jsonb), taşımadan önceki hâl.
    public List<DayItem> Summary { get; set; } = new();
}

public class DayItem
{
    public string Key { get; set; } = null!;
    public int Count { get; set; }
    public bool Ok { get; set; }
    public int RestrictedCount { get; set; }    // yalnız yöneticilere açık satır sayısı (notlar)
    public List<DayRow> Rows { get; set; } = new();

    // Yalnız "tomorrow" maddesinde.
    public bool? Published { get; set; }
    public int? DraftCount { get; set; }
    public int? OpenShiftCount { get; set; }
    public string? FirstStart { get; set; }
    public int? People { get; set; }
}

public class DayRow
{
    public Guid? RefId { get; set; }            // giriş, vardiya, liste, görev ya da not
    public string Text { get; set; } = null!;
    public string? Detail { get; set; }
    public bool Restricted { get; set; }        // yöneticilere özel not
    public Guid? AuthorId { get; set; }
}
