using Shift.Domain.Common;

namespace Shift.Domain.Entities;

// Eğitim kartı: tek iş, birkaç adım. Aynı zamanda beceri tablosunun sütunudur
// ("yapabiliyor" = TrainingProgress.ApprovedAt). Silinen kart pasifleşir, geçmiş onaylar kalır.
public class TrainingCard : BaseEntity, ITenantEntity
{
    public Guid TenantId { get; set; }

    public Guid? BranchId { get; set; }      // null = bütün şubeler
    public Branch? Branch { get; set; }
    public Guid? PositionId { get; set; }    // null = herkes öğrenir
    public Position? Position { get; set; }

    public string Title { get; set; } = string.Empty;
    public string Steps { get; set; } = string.Empty;   // satır başına bir adım
    public string? VideoUrl { get; set; }               // dış bağlantı; video barındırılmaz

    public int? Day { get; set; }            // ilk iki haftanın kaçıncı günü (1–14); null = sırasız
    public bool NeededOnShift { get; set; }  // çizelge: her an bunu bilen biri vardiyada olsun (yalnız bilgi verir)

    public bool IsActive { get; set; } = true;
}

public class TrainingProgress : BaseEntity, ITenantEntity
{
    public Guid TenantId { get; set; }

    public Guid CardId { get; set; }
    public TrainingCard Card { get; set; } = null!;
    public Guid UserId { get; set; }
    public User User { get; set; } = null!;

    public DateTime? ReadyAt { get; set; }      // "denedim, gösterebilirim" (kişinin kendisi)
    public DateTime? ApprovedAt { get; set; }   // "gösterdim, yaptı" (eğiten)
    public Guid? ApprovedByUserId { get; set; }
    public User? ApprovedByUser { get; set; }
}
