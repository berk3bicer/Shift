using Shift.Domain.Common;

namespace Shift.Domain.Entities;

// Personeller arası vardiya TAKASI. Akış: talep eden önerir → karşı personel kabul eder →
// yönetici onaylar → vardiyalar el değiştirir. Yönetici onayına kadar hiçbir vardiya değişmez.
//   Single: talep edenin bir vardiyası (+ isteğe bağlı karşı tarafın bir vardiyası ile değişim;
//           karşı vardiya boşsa "devir": karşı personel vardiyayı alır, karşılığında vermez).
//   Week:   o haftadaki (henüz başlamamış) TÜM vardiyalar iki personel arasında yer değiştirir.
public class ShiftTrade : BaseEntity, ITenantEntity
{
    public Guid TenantId { get; set; }

    public Guid RequesterUserId { get; set; }
    public Guid TargetUserId { get; set; }

    public TradeScope Scope { get; set; }
    public Guid? RequesterShiftId { get; set; }  // Single: benim vardiyam
    public Guid? TargetShiftId { get; set; }     // Single: karşıdan istediğim (null = devir)
    public DateOnly? WeekStart { get; set; }     // Week: haftanın Pazartesi'si

    // Yönetici bildirimi bu şubeye yönlendirilir.
    public Guid BranchId { get; set; }

    public string? Note { get; set; }
    public TradeStatus Status { get; set; } = TradeStatus.AwaitingColleague;

    public DateTime? ColleagueRespondedAt { get; set; }
    public Guid? DecidedByUserId { get; set; }
    public DateTime? DecidedAt { get; set; }
}

public enum TradeScope { Single = 0, Week = 1 }

public enum TradeStatus
{
    AwaitingColleague = 0, // karşı personelin kabulü bekleniyor
    AwaitingManager = 1,   // personel kabul etti, yönetici onayı bekleniyor
    Approved = 2,          // yönetici onayladı, vardiyalar değişti
    Rejected = 3,          // karşı personel ya da yönetici reddetti
    Cancelled = 4          // talep eden vazgeçti
}
