using Shift.Domain.Common;

namespace Shift.Domain.Entities;

// Bir personelin BİR haftadaki fazla mesaisinin yönetici onayı. Ayar "fazla mesai onayı
// zorunlu" ise onaysız haftası olan dönem kapatılamaz. Kayıt = onay; silmek = onayı kaldırmak.
public class OvertimeApproval : BaseEntity, ITenantEntity
{
    public Guid TenantId { get; set; }
    public Guid UserId { get; set; }
    public DateOnly WeekStart { get; set; }   // Haftanın Pazartesi'si
    public Guid ApprovedByUserId { get; set; }
    public DateTime ApprovedAt { get; set; }
}
