using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Authorization;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;

namespace Shift.Application.Features.Shifts.CopyWeek;

// Bir şubenin bir haftasındaki vardiyaları başka bir haftaya TASLAK olarak kopyalar
// ("bu haftayı sonraki haftaya aktar" / "geçen haftayı kopyala"). Yayınlamak ayrı adım:
// ekip sen yayınlayana kadar bildirim almaz.
public record CopyWeekCommand(Guid BranchId, DateOnly SourceWeekStart, DateOnly TargetWeekStart) : IRequest<FillResult>;

public class CopyWeekValidator : AbstractValidator<CopyWeekCommand>
{
    public CopyWeekValidator()
    {
        RuleFor(x => x.BranchId).NotEmpty();
        RuleFor(x => x.SourceWeekStart.DayOfWeek).Equal(DayOfWeek.Monday).WithMessage("Kaynak hafta Pazartesi ile başlamalı.");
        RuleFor(x => x.TargetWeekStart.DayOfWeek).Equal(DayOfWeek.Monday).WithMessage("Hedef hafta Pazartesi ile başlamalı.");
        RuleFor(x => x).Must(x => x.SourceWeekStart != x.TargetWeekStart).WithMessage("Kaynak ve hedef hafta aynı olamaz.");
    }
}

public class CopyWeekHandler : IRequestHandler<CopyWeekCommand, FillResult>
{
    private readonly IShiftDbContext _db;
    private readonly IShiftRuleChecker _ruleChecker;
    private readonly ICurrentUserProvider _currentUser;

    public CopyWeekHandler(IShiftDbContext db, IShiftRuleChecker ruleChecker, ICurrentUserProvider currentUser)
    {
        _db = db;
        _ruleChecker = ruleChecker;
        _currentUser = currentUser;
    }

    public async Task<FillResult> Handle(CopyWeekCommand r, CancellationToken ct)
    {
        if (!await _db.Branches.AnyAsync(b => b.Id == r.BranchId, ct))
            throw new InvalidOperationException("Şube bulunamadı.");

        var from = r.SourceWeekStart.ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc);
        var to = from.AddDays(7);
        var days = r.TargetWeekStart.DayNumber - r.SourceWeekStart.DayNumber;

        // Havuza sunulan vardiya da haftanın ihtiyacıdır; durumuna bakmadan hepsi kopyalanır.
        var source = await _db.Shifts
            .Where(s => s.BranchId == r.BranchId && s.StartTime >= from && s.StartTime < to)
            .ToListAsync(ct);

        var me = await AccessScope.LoadAsync(_db, _currentUser, ct);
        return await WeekFiller.FillAsync(_db, _ruleChecker, me.IsOwner, r.BranchId,
            source.Select(s => new FillItem(s.PositionId, s.UserId, s.StartTime.AddDays(days), s.EndTime.AddDays(days), s.Notes)).ToList(), ct);
    }
}
