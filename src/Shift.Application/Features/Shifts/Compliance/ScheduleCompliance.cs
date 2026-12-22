using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;
using Shift.Domain.Entities;

namespace Shift.Application.Features.Shifts.Compliance;

// Şubenin verilen aralıktaki planının kanun denetimi: çizelgedeki uyarı şeridi.
public record ScheduleComplianceQuery(Guid BranchId, DateTime RangeStart, DateTime RangeEnd)
    : IRequest<IReadOnlyList<ScheduleIssueDto>>;

public record ScheduleIssueDto(
    Guid UserId, string UserFullName, int Rule, DateOnly Period, decimal Value, string Message,
    bool IsLimit, bool NeedsReason, bool BlocksPublish, string? Reason, string? ReasonBy, IReadOnlyList<Guid> ShiftIds);

// Tek uyarıya gerekçe. Uyarı sunucuda yeniden hesaplanır; istemcinin gönderdiği değere güvenilmez.
public record SetLaborReasonCommand(Guid BranchId, Guid UserId, int Rule, DateOnly Period, string Reason) : IRequest;

public class ScheduleComplianceValidator : AbstractValidator<ScheduleComplianceQuery>
{
    public ScheduleComplianceValidator()
    {
        RuleFor(x => x.RangeEnd).GreaterThan(x => x.RangeStart).WithMessage("Tarih aralığı hatalı.");
        RuleFor(x => x).Must(x => (x.RangeEnd - x.RangeStart).TotalDays <= 31).WithMessage("En çok bir aylık plan denetlenebilir.");
    }
}

public class SetLaborReasonValidator : AbstractValidator<SetLaborReasonCommand>
{
    public SetLaborReasonValidator()
    {
        RuleFor(x => x.Reason).NotEmpty().WithMessage("Gerekçe yaz.").MaximumLength(300);
        RuleFor(x => x.Period.Year).InclusiveBetween(2020, 2100).WithMessage("Tarih hatalı.");
    }
}

public class ScheduleComplianceHandlers :
    IRequestHandler<ScheduleComplianceQuery, IReadOnlyList<ScheduleIssueDto>>,
    IRequestHandler<SetLaborReasonCommand>
{
    private readonly IShiftDbContext _db;
    private readonly ICurrentUserProvider _currentUser;

    public ScheduleComplianceHandlers(IShiftDbContext db, ICurrentUserProvider currentUser)
    {
        _db = db;
        _currentUser = currentUser;
    }

    public async Task<IReadOnlyList<ScheduleIssueDto>> Handle(ScheduleComplianceQuery q, CancellationToken ct)
    {
        var shifts = await _db.Shifts.AsNoTracking()
            .Where(s => s.BranchId == q.BranchId && s.UserId != null && s.StartTime >= q.RangeStart && s.StartTime < q.RangeEnd)
            .Select(s => new { s.Id, UserId = s.UserId!.Value, s.Status }).ToListAsync(ct);
        var ids = shifts.Select(s => s.Id).ToHashSet();
        var drafts = shifts.Where(s => s.Status == ShiftStatus.Draft).Select(s => s.Id).ToHashSet();
        var users = shifts.Select(s => s.UserId).Distinct().ToList();

        var issues = (await LaborCompliance.EvaluateAsync(_db, users, q.RangeStart, q.RangeEnd.AddTicks(-1), ct))
            .Where(i => i.Issue.ShiftIds.Any(ids.Contains)).ToList();
        var reasons = await LaborCompliance.ReasonsAsync(_db, issues, ct);

        var nameIds = users.Concat(reasons.Select(r => r.CreatedByUserId)).Distinct().ToList();
        var names = await _db.Users.Where(u => nameIds.Contains(u.Id)).ToDictionaryAsync(u => u.Id, u => u.FullName, ct);

        return issues.Select(i =>
            {
                var r = reasons.FirstOrDefault(x => LaborCompliance.Covers(x, i));
                return new ScheduleIssueDto(i.UserId, names.GetValueOrDefault(i.UserId, "Personel"),
                    (int)i.Issue.Rule, i.Issue.Period, i.Issue.Value, i.Issue.Message, i.Issue.IsLimit, i.Issue.NeedsReason,
                    i.Issue.NeedsReason && i.Issue.ShiftIds.Any(drafts.Contains),
                    r?.Reason, r is null ? null : names.GetValueOrDefault(r.CreatedByUserId),
                    i.Issue.MarkedIds.Where(ids.Contains).ToList());
            })
            .OrderByDescending(i => i.IsLimit).ThenBy(i => i.Reason != null)
            .ThenBy(i => i.UserFullName).ThenBy(i => i.Period).ToList();
    }

    public async Task Handle(SetLaborReasonCommand r, CancellationToken ct)
    {
        var day = r.Period.ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc);
        var issue = (await LaborCompliance.EvaluateAsync(_db, [r.UserId], day, day.AddDays(7), ct))
            .FirstOrDefault(i => (int)i.Issue.Rule == r.Rule && i.Issue.Period == r.Period && i.Issue.NeedsReason)
            ?? throw new InvalidOperationException("Bu uyarı artık geçerli değil. Sayfayı yenile.");
        if (!await _db.Shifts.AnyAsync(s => s.BranchId == r.BranchId && issue.Issue.ShiftIds.Contains(s.Id), ct))
            throw new InvalidOperationException("Bu uyarı seçili şubeye ait değil.");

        _db.LaborRuleReasons.Add(LaborCompliance.NewReason(issue, r.BranchId, _currentUser.GetUserId(), r.Reason));
        await _db.SaveChangesAsync(ct);
    }
}
