using Shift.Domain.Common;

namespace Shift.Domain.Entities;

public enum DeletionKind
{
    Business = 0, // işletme bütün kayıtlarıyla silindi (kurucu)
    Person = 1,   // ayrılan kişinin bilgileri silindi (işletme sahibi)
    PriceRequest = 2, // siteden gelen fiyat isteği silindi (süresi doldu ya da kurucu sildi)
    CardNote = 3      // kart kodunun notu silindi (süresi doldu ya da kurucu sildi)
}

// Silme işleminin kaydı: ne, ne zaman. Ad ya da e-posta YAZILMAZ, yalnız kimlik numaraları.
// En az üç yıl saklanır (Silme, Yok Etme ve Anonimleştirme Yönetmeliği m.7/3); bu yüzden ITenantEntity
// DEĞİLDİR, işletme silinince de durur. Yedekten dönülürse hangi silmenin tekrarlanacağını da bu söyler.
public class DeletionRecord : BaseEntity
{
    public DeletionKind Kind { get; set; }
    public Guid TenantId { get; set; }  // işletmeye ait değilse boş (fiyat isteği, kart notu)
    public Guid? PersonId { get; set; } // silinen kişinin, isteğin ya da kodun kayıt numarası
    public Guid? ByUserId { get; set; } // null = kurucu
}
