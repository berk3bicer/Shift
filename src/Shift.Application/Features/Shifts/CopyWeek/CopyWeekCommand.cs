using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Domain.Entities;
using ShiftEntity = Shift.Domain.Entities.Shift;

namespace Shift.Application.Features.Shifts.CopyWeek;

// Bir şubenin bir haftasındaki vardiyaları başka bir haftaya TASLAK olarak kopyalar
// ("bu haftayı sonraki haftaya aktar" / "geçen haftayı kopyala"). Yayınlamak ayrı adım:
// ekip sen yayınlayana kadar bildirim almaz.
public record CopyWeekCommand(Guid BranchId, DateOnly SourceWeekStart, DateOnly TargetWeekStart) : IRequest<CopyWeekResult>;

// Skipped: çakışma/izin/yinelenme nedeniyle atlananlar; Reasons: en çok 5 farklı neden.
public record CopyWeekResult(int Copied, int Skipped, IReadOnlyList<string> Reasons, IReadOnlyList<string> Warnings);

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

public class CopyWeekHandler : IRequestHandler<CopyWeekCommand, CopyWeekResult>
{
    private readonly IShiftDbContext _db;
    private readonly IShiftRuleChecker _ruleChecker;

    public CopyWeekHandler(IShiftDbContext db, IShiftRuleChecker ruleChecker)
    {
        _db = db;
        _ruleChecker = ruleChecker;
    }

    public async Task<CopyWeekResult> Handle(CopyWeekCommand r, CancellationToken ct)
    {
        if (!await _db.Branches.AnyAsync(b => b.Id == r.BranchId, ct))
            throw new InvalidOperationException("Şube bulunamadı.");

        var from = r.SourceWeekStart.ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc);
        var to = from.AddDays(7);
        var days = r.TargetWeekStart.DayNumber - r.SourceWeekStart.DayNumber;

        var source = await _db.Shifts
            .Where(s => s.BranchId == r.BranchId && s.StartTime >= from && s.StartTime < to
                     && (s.Status == ShiftStatus.Draft || s.Status == ShiftStatus.Published || s.Status == ShiftStatus.Filled))
            .OrderBy(s => s.StartTime).ToListAsync(ct);

        int copied = 0, skipped = 0;
        var reasons = new List<string>();
        var warnings = new HashSet<string>();

        foreach (var s in source)
        {
            var start = s.StartTime.AddDays(days);
            var end = s.EndTime.AddDays(days);

            // Hedef haftada aynı kişi/pozisyon/saatte zaten vardiya varsa tekrar ekleme.
            var exists = await _db.Shifts.AnyAsync(x => x.BranchId == r.BranchId && x.StartTime == start
                && x.EndTime == end && x.UserId == s.UserId && x.PositionId == s.PositionId, ct);
            if (exists) { skipped++; Add(reasons, "Hedef haftada zaten var olan vardiyalar atlandı."); continue; }

            try
            {
                foreach (var w in await _ruleChecker.CheckAsync(s.UserId, start, end, null, ct)) warnings.Add(w);
            }
            catch (InvalidOperationException ex)
            {
                skipped++; Add(reasons, ex.Message); continue;
            }

            _db.Shifts.Add(new ShiftEntity
            {
                BranchId = s.BranchId, PositionId = s.PositionId, UserId = s.UserId,
                StartTime = start, EndTime = end, Notes = s.Notes, Status = ShiftStatus.Draft
            });
            await _db.SaveChangesAsync(ct); // sonraki kontroller bu kopyayı da görsün
            copied++;
        }
        return new CopyWeekResult(copied, skipped, reasons, warnings.ToList());
    }

    private static void Add(List<string> reasons, string msg)
    {
        if (reasons.Count < 5 && !reasons.Contains(msg)) reasons.Add(msg);
    }
}
