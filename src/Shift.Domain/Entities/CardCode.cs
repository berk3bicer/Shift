using Shift.Domain.Common;

namespace Shift.Domain.Entities;

// Basılı kartın kodu: her kod toplamda BİR kez kullanılır. İşletmeye ait değildir.
public class CardCode : BaseEntity
{
    public string Code { get; set; } = string.Empty; // büyük harf ve rakam, çizgisiz
    public int Days { get; set; } = 30;
    public DateTime? UsedAt { get; set; }
    public Guid? UsedByTenantId { get; set; } // bilerek yabancı anahtar değil: işletme silinse de kod kullanılmış kalır
    public string? Note { get; set; } // kurucunun notu: kart kime verildi. Yalnız yönetimde görünür
    public DateTime? SeenAt { get; set; } // kurucu yönetimde gördü; boşsa "Yeni"
}
