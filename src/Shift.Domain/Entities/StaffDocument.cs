using Shift.Domain.Common;

namespace Shift.Domain.Entities;

// İşletmenin personelden istediği belge; dosyaları DocumentFile satırlarında durur.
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

// Bir kişinin bir belgesi (tek kayıt; Belgeler sayfası, kişi sayfası ve Belgelerim hep bunu gösterir).
// Belge "var" sayılır: elden alındıysa (OnPaper) ya da kabul edilmiş güncel dosyası varsa. İkisi de yoksa
// satır yalnız bekleyen/geri çevrilen dosyaları ya da "başka belge"nin adını taşır ve ExpiresOn boştur.
public class StaffDocument : BaseEntity, ITenantEntity
{
    public Guid TenantId { get; set; }

    public Guid? TypeId { get; set; }          // null = listede olmayan "başka belge" (Title)
    public DocumentType? Type { get; set; }
    public string? Title { get; set; }
    public Guid UserId { get; set; }
    public User User { get; set; } = null!;
    public bool OnPaper { get; set; }          // elden alındı
    public DateOnly? ExpiresOn { get; set; }
    public DateTime? ReceivedAt { get; set; }
    public Guid? ReceivedByUserId { get; set; }

    public ICollection<DocumentFile> Files { get; set; } = new List<DocumentFile>();
}

public enum DocumentFileStatus { Accepted = 0, Pending = 1, Rejected = 2 }

// Belgenin şifreli saklanan dosyası.
public class DocumentFile : BaseEntity, ITenantEntity
{
    public Guid TenantId { get; set; }

    public Guid StaffDocumentId { get; set; }
    public StaffDocument StaffDocument { get; set; } = null!;
    public Guid UserId { get; set; }           // belgenin sahibi
    public User User { get; set; } = null!;
    public string StorageKey { get; set; } = string.Empty;
    public string FileName { get; set; } = string.Empty;
    public string ContentType { get; set; } = string.Empty;
    public long Size { get; set; }
    public string ContentHash { get; set; } = string.Empty;   // kopan bağlantıda aynı dosya iki kez eklenmesin
    public Guid? UploadedByUserId { get; set; }
    public User? UploadedByUser { get; set; }
    public DocumentFileStatus Status { get; set; }
    public string? RejectNote { get; set; }
    public DateOnly? ProposedExpiresOn { get; set; }
    public DateTime? ReplacedAt { get; set; }  // yeni sürüm geldi: "Önceki dosyalar"
}
