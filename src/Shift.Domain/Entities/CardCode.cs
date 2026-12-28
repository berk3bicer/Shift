using Shift.Domain.Common;

namespace Shift.Domain.Entities;

// Basılı kartın kodu: her kod toplamda BİR kez kullanılır. İşletmeye ait değildir ve kişisel veri taşımaz.
public class CardCode : BaseEntity
{
    public string Code { get; set; } = string.Empty; // büyük harf ve rakam, çizgisiz
    public int Days { get; set; } = 30;
    public DateTime? UsedAt { get; set; }
    public Guid? UsedByTenantId { get; set; } // bilerek yabancı anahtar değil: işletme silinse de kod kullanılmış kalır
    public DateTime? SeenAt { get; set; } // kurucu yönetimde gördü; boşsa "Yeni"
}
