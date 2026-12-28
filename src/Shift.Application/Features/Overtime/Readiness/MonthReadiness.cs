using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Features.TimeClocks;
using Shift.Application.Common.Authorization;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;
using Shift.Application.Common.Services.Overtime;
using Shift.Application.Features.Timesheets;
using Shift.Domain.Entities;

namespace Shift.Application.Features.Overtime.Readiness;

// Ay sonu hazırlığı: kapatmadan önce ne eksik. Ayı kapanmış kişinin eksiği sorulmaz; onayı ve avans talebi yine sayılır.
public record MonthReadinessQuery(DateOnly Month) : IRequest<MonthReadinessDto>;

public record MonthReadinessDto(
    DateOnly Month, IReadOnlyList<PersonDays> MissingOut, IReadOnlyList<PersonDays> PendingClock,
    OvertimeWaitingDto OvertimeWaiting, IReadOnlyList<string> NoRate, int AdvanceRequests, ApprovalCounts Approvals, string BusinessName);
public record PersonDays(Guid UserId, string FullName, IReadOnlyList<DateOnly> Days);
public record OvertimeWaitingDto(int Weeks, IReadOnlyList<string> People);
public record ApprovalCounts(int Total, int Approved, int Waiting, int Disputed, int NotSent, int Outdated);

public class MonthReadinessValidator : AbstractValidator<MonthReadinessQuery>
{
    public MonthReadinessValidator() => RuleFor(x => x.Month).Must(PayrollMonth.Valid).WithMessage(PayrollMonth.InvalidMessage);
}

public class MonthReadinessHandler(IShiftDbContext db, ICurrentUserProvider currentUser, IOvertimeCalculator calculator)
    : IRequestHandler<MonthReadinessQuery, MonthReadinessDto>
{
    public async Task<MonthReadinessDto> Handle(MonthReadinessQuery q, CancellationToken ct)
    {
        var scope = await AccessScope.LoadAsync(db, currentUser, ct);
        var from = PayrollMonth.Of(q.Month);
        var to = PayrollMonth.End(from);
        var now = BusinessTime.Now();
        // Kapanışla aynı aralık: ilk haftanın aydan önceki günleri fazla mesai eşiğini etkiler.
        var openFrom = PayrollWeek.StartOf(from).ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc);
        var openTo = to.AddDays(1).ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc);
        var closed = await PayrollMonth.ClosedUsersAsync(db, from, ct);
        var visible = scope.PayUserIds(db);

        var people = await db.Users.Where(u => visible.Contains(u.Id)).OrderBy(u => u.FullName)
                .Select(u => new
                {
                    u.Id, u.FullName, u.IsActive,
                    Rate = u.HourlyRateOverride ?? (u.Position != null ? u.Position.HourlyRate : null),
                    IsOwner = db.UserRoles.Any(x => x.UserId == u.Id && x.Role.Type == RoleType.Owner)
                }).ToListAsync(ct);
        var ids = people.Select(p => p.Id).ToList();
        var undecidedIds = db.TimeClocks.Where(ClockPending.Undecided).Select(t => t.Id);
        var clocks = (await db.TimeClocks
                .Where(t => ids.Contains(t.UserId) && t.CheckInTime >= openFrom && t.CheckInTime < openTo)
                .Select(t => new
                {
                    t.UserId, t.CheckInTime, Open = t.CheckOutTime == null,
                    Pending = undecidedIds.Contains(t.Id)
                })
                .ToListAsync(ct)).ToLookup(t => t.UserId);
        var approvals = (await db.TimesheetApprovals.Where(a => ids.Contains(a.UserId) && a.Month == from).ToListAsync(ct))
            .GroupBy(a => a.UserId).ToDictionary(g => g.Key, g => g.MaxBy(a => a.SentAt));
        var needsApproval = (await db.OvertimeSettings.FirstOrDefaultAsync(ct))?.RequireOvertimeApproval ?? false;

        var missing = new List<PersonDays>();
        var pending = new List<PersonDays>();
        var waitingPeople = new List<string>();
        var noRate = new List<string>();
        var states = new List<TimesheetState>();
        var waitingWeeks = 0;
        foreach (var p in people)
        {
            List<DateOnly> Days(IEnumerable<DateTime> list) => list.Select(DateOnly.FromDateTime).Distinct().Order().ToList();
            // Hâlâ içeride olan kişinin çıkışı "eksik" değildir.
            var isClosed = closed.Contains(p.Id);
            var open = Days(clocks[p.Id].Where(c => c.Open && TimesheetApprovals.OutMissing(c.CheckInTime, now)).Select(c => c.CheckInTime));
            if (!isClosed && open.Count > 0) missing.Add(new(p.Id, p.FullName, open));
            var undecided = Days(clocks[p.Id].Where(c => c.Pending).Select(c => c.CheckInTime));
            if (!isClosed && undecided.Count > 0) pending.Add(new(p.Id, p.FullName, undecided));

            if (!clocks[p.Id].Any(c => DateOnly.FromDateTime(c.CheckInTime) >= from)) continue;
            if (!isClosed && p.Rate is null) noRate.Add(p.FullName);
            var summary = await calculator.CalculateForUserAsync(p.Id, from, to, ct);
            var unapproved = needsApproval && !isClosed ? summary.Weeks.Count(w => !w.Approved) : 0;
            if (unapproved > 0)
            {
                waitingWeeks += unapproved;
                waitingPeople.Add(p.FullName);
            }
            // Cetvel sahibe ve pasif kişiye gönderilmez.
            if (p.IsActive && !p.IsOwner)
                states.Add(TimesheetApprovals.State(approvals.GetValueOrDefault(p.Id), summary.Days).State);
        }

        var advances = await db.PayItems.CountAsync(i => ids.Contains(i.UserId) && i.Status == PayItemStatus.Requested, ct);
        var business = await db.Tenants.Where(t => db.Users.Any(u => u.Id == scope.UserId && u.TenantId == t.Id)).Select(t => t.Name).FirstOrDefaultAsync(ct) ?? "";
        int Of(TimesheetState s) => states.Count(x => x == s);
        return new(from, missing, pending, new(waitingWeeks, waitingPeople), noRate, advances,
            new(states.Count, Of(TimesheetState.Approved), Of(TimesheetState.Waiting), Of(TimesheetState.Disputed),
                Of(TimesheetState.NotSent), Of(TimesheetState.Outdated)), business);
    }
}
