using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;
using Shift.Application.Common.Services.Overtime;

namespace Shift.Application.Features.Overtime.Mine;

// Personelin kendi ayı. Ay kapandıysa donmuş kayıt, kapanmadıysa canlı hesap döner; ikisi de
// bordronun kullandığı rakamdır, burada ayrı bir hesap YOK.
public record MyHoursQuery(DateOnly? Month) : IRequest<MyHoursDto>;

public record MyHoursDto(
    DateOnly From,
    DateOnly To,
    decimal TotalHours,
    decimal NormalHours,
    decimal OvertimeHours,
    IReadOnlyList<MyWeekDto> Weeks,
    bool IsClosed,           // bordro kapandı: rakam artık değişmez
    bool HasEarlier,         // bu aydan önce kaydı var mı (önceki ay düğmesi)
    bool PayVisible,         // işletme kazancı gösteriyor mu
    MyPayDto? Pay);          // gizliyse ya da saat ücreti girilmemişse null

public record MyWeekDto(DateOnly WeekStart, decimal TotalHours, decimal OvertimeHours);

// Kalemlerin toplamı her zaman Total'a eşittir.
public record MyPayDto(
    decimal HourlyRate, decimal OvertimeMultiplier,
    decimal Normal, decimal Overtime, decimal Night, decimal Weekend, decimal Holiday,
    decimal Total);

public class MyHoursHandler : IRequestHandler<MyHoursQuery, MyHoursDto>
{
    private readonly IShiftDbContext _db;
    private readonly ICurrentUserProvider _currentUser;
    private readonly IOvertimeCalculator _calculator;

    public MyHoursHandler(IShiftDbContext db, ICurrentUserProvider currentUser, IOvertimeCalculator calculator)
        => (_db, _currentUser, _calculator) = (db, currentUser, calculator);

    public async Task<MyHoursDto> Handle(MyHoursQuery q, CancellationToken ct)
    {
        var me = _currentUser.GetUserId() ?? throw new UnauthorizedAccessException("Oturum bulunamadı.");
        var any = q.Month ?? DateOnly.FromDateTime(BusinessTime.Now());
        var from = new DateOnly(any.Year, any.Month, 1);
        var to = from.AddMonths(1).AddDays(-1);

        var payVisible = (await _db.OvertimeSettings.FirstOrDefaultAsync(ct))?.ShowPayToStaff ?? true;
        var fromDt = from.ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc);
        var hasEarlier = await _db.TimeClocks.AnyAsync(t => t.UserId == me && t.CheckInTime < fromDt, ct);

        var closed = await _db.OvertimeRecords.FirstOrDefaultAsync(
            o => o.UserId == me && o.IsLocked && o.PeriodStart == from && o.PeriodEnd == to, ct);
        if (closed is not null)
            return new(from, to, closed.TotalHours, closed.NormalHours, closed.OvertimeHours,
                closed.Weeks.OrderBy(w => w.WeekStart).Select(w => new MyWeekDto(w.WeekStart, w.TotalHours, w.OvertimeHours)).ToList(),
                IsClosed: true, hasEarlier, payVisible,
                payVisible ? Pay(closed.OvertimeHours, closed.AppliedHourlyRate, closed.OvertimeMultiplier,
                    closed.NightPremium, closed.WeekendPremium, closed.HolidayPremium, closed.GrossAmount) : null);

        var live = await _calculator.CalculateForUserAsync(me, from, to, ct);
        return new(from, to, live.TotalHours, live.NormalHours, live.OvertimeHours,
            live.Weeks.Select(w => new MyWeekDto(w.WeekStart, w.TotalHours, w.OvertimeHours)).ToList(),
            IsClosed: false, hasEarlier, payVisible,
            payVisible ? Pay(live.OvertimeHours, live.AppliedHourlyRate, live.OvertimeMultiplier,
                live.NightPremium, live.WeekendPremium, live.HolidayPremium, live.GrossAmount) : null);
    }

    // Normal kalem toplamdan geri bulunur: ayrı ayrı yuvarlamadan doğacak kuruş farkı ekrana çıkmaz.
    private static MyPayDto? Pay(decimal overtimeHours, decimal? rate, decimal? multiplier,
        decimal? night, decimal? weekend, decimal? holiday, decimal? gross)
    {
        if (rate is not { } r || gross is not { } total) return null;
        var m = multiplier ?? 1m;
        var overtime = Math.Round(overtimeHours * r * m, 2, MidpointRounding.AwayFromZero);
        var (n, w, h) = (night ?? 0m, weekend ?? 0m, holiday ?? 0m);
        return new(r, m, total - overtime - n - w - h, overtime, n, w, h, total);
    }
}
