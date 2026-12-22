using Shift.Domain.Common;

namespace Shift.Domain.Entities;

// İşletmenin personelden istediği belge. Yalnız "var / yok" ve son tarih tutulur; dosya YÜKLENMEZ.
// Sağlık ve sabıka gibi özel nitelikli veri içeren belge türü açılamaz (SaveDocumentTypeValidator).
public class DocumentType : BaseEntity, ITenantEntity
{
    public Guid TenantId { get; set; }

    public string Name { get; set; } = string.Empty;
    public Guid? PositionId { get; set; }     // null = herkesten istenir
    public Position? Position { get; set; }
    public bool HasExpiry { get; set; }       // işaretlerken son tarih sorulur
    public bool WarnOnSchedule { get; set; }  // belgesi eksik olan plana yazılınca çizelgede görünür
    public bool IsActive { get; set; } = true;
}

// Kayıt varsa belge alınmıştır.
public class StaffDocument : BaseEntity, ITenantEntity
{
    public Guid TenantId { get; set; }

    public Guid TypeId { get; set; }
    public DocumentType Type { get; set; } = null!;
    public Guid UserId { get; set; }
    public User User { get; set; } = null!;
    public DateOnly? ExpiresOn { get; set; }
}
