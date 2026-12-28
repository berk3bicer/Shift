using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Domain.Entities;

namespace Shift.Application.Common.Services.Overtime;

// Bir kişinin bir ayındaki avans, kesinti ve ek ödeme toplamı. Yalnız geçerli (Active) kalemler sayılır.
public record PayTotals(decimal Advance, decimal Deduction, decimal Bonus)
{
    public static readonly PayTotals None = new(0, 0, 0);

    public static PayTotals Of(IEnumerable<PayItem> items)
    {
        var active = items.Where(i => i.Status == PayItemStatus.Active).ToList();
        decimal Sum(PayItemKind kind) => active.Where(i => i.Kind == kind).Sum(i => i.Amount);
        return new(Sum(PayItemKind.Advance), Sum(PayItemKind.Deduction), Sum(PayItemKind.Bonus));
    }

    // Ücret yoksa ödenecek de bilinmez. Eksi çıkabilir (avans kazancı aştı): sıfıra yuvarlanmaz.
    public decimal? Payable(decimal? gross) => gross + Bonus - Advance - Deduction;

    // Dönem kayıtlarının toplamları. Bir ayın kalemleri, o ayın SON gününü içeren döneme yazılır:
    // ay iki dönemde kapatılırsa iki kez sayılmaz.
    public static async Task<Func<Guid, DateOnly, DateOnly, PayTotals>> ForPeriodsAsync(
        IShiftDbContext db, IReadOnlyCollection<Guid> userIds, CancellationToken ct)
    {
        var items = (await db.PayItems.Where(i => userIds.Contains(i.UserId) && i.Status == PayItemStatus.Active).ToListAsync(ct))
            .ToLookup(i => i.UserId);
        return (user, from, to) => Of(items[user].Where(i => PayrollMonth.End(i.Month) >= from && PayrollMonth.End(i.Month) <= to));
    }
}

// Ay sınırı ve "kapandı mı". Kapalı ay: kişinin o ayla kesişen kilitli bir dönem kaydı var.
public static class PayrollMonth
{
    // Eksik ya da saçma gelen ay parametresi tarih hesabını taşırmasın.
    public const string InvalidMessage = "Ay seç.";
    public static bool Valid(DateOnly month) => month.Year is >= 2000 and <= 2100;

    public static DateOnly Of(DateOnly day) => new(day.Year, day.Month, 1);
    public static DateOnly End(DateOnly month) => Of(month).AddMonths(1).AddDays(-1);

    public static async Task<HashSet<Guid>> ClosedUsersAsync(IShiftDbContext db, DateOnly month, CancellationToken ct)
    {
        var (from, to) = (Of(month), End(month));
        return (await db.OvertimeRecords.Where(o => o.IsLocked && o.PeriodStart <= to && o.PeriodEnd >= from)
            .Select(o => o.UserId).ToListAsync(ct)).ToHashSet();
    }
}
