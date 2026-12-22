using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Authorization;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;
using Shift.Application.Features.ShiftNotes.Summary;
using Shift.Domain.Entities;

namespace Shift.Application.Features.Pulse;

// Yöneticinin haftalık görünümü: günlerin nabzı, düşük günde plan ne diyordu, kime teşekkür edildi.
public record PulseWeekQuery(Guid BranchId, DateOnly WeekStart) : IRequest<PulseWeekDto>;

public record PulseWeekDto(
    bool Enabled, DateOnly WeekStart,
    double? Average, double? PreviousAverage,
    int ShiftCount,                              // haftada biten vardiya; cevaplar bunun içinden
    IReadOnlyList<PulseDayDto> Days, IReadOnlyList<PulseAnswerDto> Answers,
    IReadOnlyList<PulseWatchDto> Watch, IReadOnlyList<ThanksDto> Thanks, IReadOnlyList<PulseMemberDto> Team);

public record PulseDayDto(DateOnly Date, double Average, int Count, PulseReasonDto? Reason);
// Yalnız düşük günlerde dolar.
public record PulseReasonDto(int ShiftCount, int OpenShiftCount, IReadOnlyList<string> Missing, int LateCount);
public record PulseAnswerDto(Guid Id, Guid UserId, string Name, DateOnly WorkDate, int Score, string? Comment, bool OwnerOnly);
public record PulseWatchDto(Guid UserId, string Name, IReadOnlyList<int> Scores);   // eskiden yeniye
public record PulseMemberDto(Guid UserId, string Name, int ShiftCount, DateOnly? LastWorkDate, DateTime? LastThankedAt);

public class PulseWeekHandler : IRequestHandler<PulseWeekQuery, PulseWeekDto>
{
    private readonly IShiftDbContext _db;
    private readonly ICurrentUserProvider _currentUser;

    public PulseWeekHandler(IShiftDbContext db, ICurrentUserProvider currentUser)
    {
        _db = db;
        _currentUser = currentUser;
    }

    public async Task<PulseWeekDto> Handle(PulseWeekQuery request, CancellationToken ct)
    {
        var me = await AccessScope.LoadAsync(_db, _currentUser, ct);
        var branch = request.BranchId;
        var monday = request.WeekStart.AddDays(-(((int)request.WeekStart.DayOfWeek + 6) % 7));
        var end = monday.AddDays(7);

        var pulses = await _db.ShiftPulses.VisibleTo(_db, me)
            .Where(p => p.BranchId == branch && p.WorkDate >= end.AddDays(-PulseRules.WatchDays) && p.WorkDate < end)
            .OrderByDescending(p => p.WorkDate).ThenByDescending(p => p.CreatedAt)
            .Select(p => new PulseAnswerDto(p.Id, p.UserId, p.User.FullName, p.WorkDate, p.Score, p.Comment, p.OwnerOnly))
            .ToListAsync(ct);
        var answers = pulses.Where(p => p.WorkDate >= monday).ToList();
        var previous = pulses.Where(p => p.WorkDate >= monday.AddDays(-7) && p.WorkDate < monday).ToList();

        var days = new List<PulseDayDto>();
        foreach (var g in answers.GroupBy(a => a.WorkDate).OrderBy(g => g.Key))
        {
            var average = g.Average(a => a.Score);
            PulseReasonDto? reason = null;
            if (average < PulseRules.LowDay)
            {
                var s = await new DaySummaryHandler(_db).Handle(new DaySummaryQuery(branch, g.Key), ct);
                reason = new PulseReasonDto(s.ShiftCount + s.OpenShiftCount, s.OpenShiftCount, s.NotClockedIn, s.Late.Count);
            }
            days.Add(new PulseDayDto(g.Key, Math.Round(average, 1), g.Count(), reason));
        }

        // Takdir edilebilecekler: kendinden alt kademedeki şube ekibi + bu hafta şubede çalışmış olanlar.
        var from = monday.ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc);
        var worked = (await _db.TimeClocks
            .Where(t => t.BranchId == branch && t.CheckOutTime != null && t.CheckInTime >= from.AddDays(-1) && t.CheckInTime < from.AddDays(8))
            .Select(t => new
            {
                t.UserId, t.CheckInTime, t.CheckOutTime,
                Start = _db.Shifts.Where(s => s.Id == t.ShiftId).Select(s => (DateTime?)s.StartTime).FirstOrDefault()
            }).ToListAsync(ct))
            .Where(t => PulseRules.Counts(t.CheckInTime, t.CheckOutTime))
            .Select(t => (t.UserId, Day: DateOnly.FromDateTime(t.Start ?? t.CheckInTime)))
            .Where(t => t.Day >= monday && t.Day < end).ToList();
        var workers = worked.Select(w => w.UserId).Distinct().ToList();
        var limit = me.IsOwner ? RoleType.Owner : RoleType.Manager;
        var people = await _db.Users
            .Where(u => u.IsActive && u.Id != me.UserId
                && (workers.Contains(u.Id) || _db.UserBranches.Any(b => b.UserId == u.Id && b.BranchId == branch))
                && !_db.UserRoles.Any(r => r.UserId == u.Id && r.Role.Type <= limit))
            .OrderBy(u => u.FullName)
            .Select(u => new
            {
                u.Id, u.FullName,
                Thanked = _db.ShiftThanks.Where(t => t.ToUserId == u.Id && t.BranchId == branch).Max(t => (DateTime?)t.CreatedAt)
            }).ToListAsync(ct);
        var team = people.Select(p =>
        {
            var mine = worked.Where(w => w.UserId == p.Id).Select(w => w.Day).ToList();
            return new PulseMemberDto(p.Id, p.FullName, mine.Count, mine.Count == 0 ? null : mine.Max(), p.Thanked);
        }).ToList();
        var askable = team.Select(t => t.UserId).ToHashSet();

        var watch = pulses.GroupBy(p => (p.UserId, p.Name))
            .Select(g => (g.Key, Last: g.Take(PulseRules.WatchAnswers).Select(a => a.Score).ToList()))
            .Where(g => askable.Contains(g.Key.UserId) && g.Last.Count == PulseRules.WatchAnswers && g.Last.All(s => s <= PulseRules.WatchScore))
            .Select(g => new PulseWatchDto(g.Key.UserId, g.Key.Name, Enumerable.Reverse(g.Last).ToList())).ToList();

        // Teşekkürün anı gerçek andır (UTC); işletmenin haftasına göre süzülür.
        var thanks = (await _db.ShiftThanks
            .Where(t => t.BranchId == branch && t.CreatedAt >= from.AddDays(-1) && t.CreatedAt < from.AddDays(8))
            .OrderByDescending(t => t.CreatedAt)
            .Select(t => new ThanksDto(t.Id, t.ToUserId, t.ToUser.FullName, t.FromUser.FullName, t.WorkDate, t.Message, t.CreatedAt))
            .ToListAsync(ct))
            .Where(t => DateOnly.FromDateTime(BusinessTime.FromUtc(t.CreatedAt)) is var d && d >= monday && d < end).ToList();

        return new PulseWeekDto(await PulseRules.EnabledAsync(_db, ct), monday, Mean(answers), Mean(previous),
            worked.Count(w => askable.Contains(w.UserId)), days, answers, watch, thanks, team);
    }

    private static double? Mean(List<PulseAnswerDto> a) => a.Count == 0 ? null : Math.Round(a.Average(x => x.Score), 1);
}
