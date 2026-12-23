using MediatR;
using Shift.Application.Common.Authorization;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services.Overtime;

namespace Shift.Application.Features.Overtime.Summary;

public class GetOvertimeSummaryHandler
    : IRequestHandler<GetOvertimeSummaryQuery, StaffOvertimeSummary>
{
    private readonly IOvertimeCalculator _calculator;
    private readonly IShiftDbContext _db;
    private readonly ICurrentUserProvider _currentUser;

    public GetOvertimeSummaryHandler(IOvertimeCalculator calculator, IShiftDbContext db, ICurrentUserProvider currentUser)
    {
        _db = db;
        _currentUser = currentUser;
        _calculator = calculator;
    }

    public async Task<StaffOvertimeSummary> Handle(
        GetOvertimeSummaryQuery request, CancellationToken ct)
    {
        // Tüm iş Calculator'da. Handler sadece köprü.
        // Tenant izolasyonu Calculator içindeki global filter ile zaten sağlanıyor:
        // başka tenant'ın personeli sorgulanırsa "bulunamadı" döner.
        var summary = await _calculator.CalculateForUserAsync(
            request.UserId, request.From, request.To, ct);
        // Ücreti kapalı yönetici saatleri görür (Raporlar), tutarları görmez.
        return (await AccessScope.LoadAsync(_db, _currentUser, ct)).SeesPay ? summary : summary with
        {
            AppliedHourlyRate = null, NightPremium = null, WeekendPremium = null, HolidayPremium = null, GrossAmount = null,
        };
    }
}