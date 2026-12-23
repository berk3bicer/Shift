using Shift.Domain.Common;

namespace Shift.Domain.Entities;

public enum DeletionKind
{
    Business = 0, // işletme bütün kayıtlarıyla silindi (kurucu)
    Person = 1    // ayrılan kişinin bilgileri silindi (işletme sahibi)
}

// Silme işleminin kaydı: ne, ne zaman. Ad ya da e-posta YAZILMAZ, yalnız kimlik numaraları.
// En az üç yıl saklanır (Silme, Yok Etme ve Anonimleştirme Yönetmeliği m.7/3); bu yüzden ITenantEntity
// DEĞİLDİR, işletme silinince de durur. Yedekten dönülürse hangi silmenin tekrarlanacağını da bu söyler.
public class DeletionRecord : BaseEntity
{
    public DeletionKind Kind { get; set; }
    public Guid TenantId { get; set; }
    public Guid? PersonId { get; set; }
    public Guid? ByUserId { get; set; } // null = kurucu
}
