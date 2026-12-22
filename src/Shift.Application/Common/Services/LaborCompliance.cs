using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services.Overtime;
using Shift.Domain.Entities;

namespace Shift.Application.Common.Services;

public record PersonIssue(Guid UserId, LaborIssue Issue);

// Kanun denetiminin veritabanı tarafı. Kişinin BÜTÜN şubelerdeki vardiyalarına bakar:
// iki şubede çalışanın dinlenmesi ve hafta tatili tektir.
public static class LaborCompliance
{
    // LaborRules'ın saydığı en uzun diziden (28 gün) uzun olmalı.
    private const int LookAroundDays = 35;

    // add/remove: henüz kaydedilmemiş değişikliği (yeni vardiya, takas) hesaba katar.
    public static async Task<List<PersonIssue>> EvaluateAsync(
        IShiftDbContext db, IReadOnlyCollection<Guid> userIds, DateTime from, DateTime to, CancellationToken ct,
        IReadOnlyCollection<(Guid UserId, PlannedShift Shift)>? add = null, IReadOnlyCollection<Guid>? remove = null)
    {
        var result = new List<PersonIssue>();
        if (userIds.Count == 0) return result;

        var settings = await db.OvertimeSettings.FirstOrDefaultAsync(ct);
        settings ??= new Domain.Entities.OvertimeSettings();
        if (settings.LaborCheckMode == LaborCheckMode.Off) return result;
        var pay = ClockPayRules.From(settings);
        var threshold = settings.WeeklyOvertimeThresholdHours;

        var all = await LoadAsync(db, userIds, from.Date.AddDays(-LookAroundDays), to.Date.AddDays(LookAroundDays), add, remove, ct);
        var firstWeek = PayrollWeek.StartOf(DateOnly.FromDateTime(from));
        var lastDay = DateOnly.FromDateTime(to);

        foreach (var userId in userIds.Distinct())
        {
            var issues = LaborRules.Evaluate(all[userId], pay, threshold, settings.LaborToleranceMinutes);
            for (var i = 0; i < issues.Count; i++)
            {
                var issue = issues[i];
                result.Add(new(userId, issue));
                if (issue.Rule != LaborRule.WeeklyHours || issue.Period < firstWeek || issue.Period > lastDay) continue;

                // Bu hafta fazla mesai doğuruyor: yıllık sayaç yalnız burada gerekir.
                var total = await AnnualOvertimeAsync(db, userId, issue.Period, pay, threshold, add, remove, ct);
                result[^1] = new(userId, issue with
                {
                    Message = issue.Message + $" Bu yılki fazla mesai toplamı {total:0.#} / 270 saat."
                });
                if (total > LaborRules.AnnualOvertimeLimitHours)
                    result.Add(new(userId, new LaborIssue(LaborRule.AnnualOvertime, issue.Period, total,
                        $"Yıllık 270 saat fazla mesai sınırı aşılıyor: {issue.Period:dd.MM.yyyy} haftasıyla toplam {total:0.#} saat.",
                        issue.ShiftIds, issue.MarkedIds)));
            }
        }
        return result.Where(i => !IsDisabled(settings, i.Issue.Rule))
            .Select(i => i with
            {
                Issue = i.Issue with { NeedsReason = i.Issue.IsLimit && settings.LaborCheckMode == LaborCheckMode.RequireReason }
            }).ToList();
    }

    public static bool IsDisabled(Domain.Entities.OvertimeSettings s, LaborRule rule) => (s.DisabledLaborRules & 1 << (int)rule) != 0;

    // Yılın ilk haftasından verilen haftaya kadar fazla mesai. Biten haftalarda gerçek puantaj,
    // puantajı olmayan ve gelecek haftalarda plan esas alınır.
    private static async Task<decimal> AnnualOvertimeAsync(
        IShiftDbContext db, Guid userId, DateOnly week, ClockPayRules pay, decimal threshold,
        IReadOnlyCollection<(Guid, PlannedShift)>? add, IReadOnlyCollection<Guid>? remove, CancellationToken ct)
    {
        var firstWeek = PayrollWeek.StartOf(new DateOnly(week.Year, 1, 7)); // yılın ilk Pazartesi'si
        var shifts = await LoadAsync(db, [userId], Utc(firstWeek), Utc(week.AddDays(7)), add, remove, ct);
        var overtime = LaborRules.WeeklyHours(shifts[userId].OrderBy(s => s.Start).ToList(), pay)
            .Where(w => w.Week >= firstWeek && w.Week <= week)
            .ToDictionary(w => w.Week, w => Math.Max(0, w.Hours - threshold));

        var lastEnded = PayrollWeek.StartOf(DateOnly.FromDateTime(BusinessTime.Now())).AddDays(-1);
        var until = week.AddDays(6) < lastEnded ? week.AddDays(6) : lastEnded;
        if (until > firstWeek)
        {
            var actual = await new OvertimeCalculator(db).CalculateForUserAsync(userId, firstWeek, until, ct);
            foreach (var w in actual.Weeks) overtime[w.WeekStart] = w.OvertimeHours;
        }
        return overtime.Values.Sum();
    }

    private static async Task<ILookup<Guid, PlannedShift>> LoadAsync(
        IShiftDbContext db, IReadOnlyCollection<Guid> userIds, DateTime from, DateTime to,
        IReadOnlyCollection<(Guid UserId, PlannedShift Shift)>? add, IReadOnlyCollection<Guid>? remove, CancellationToken ct)
    {
        var rows = await db.Shifts.AsNoTracking()
            .Where(s => s.UserId != null && userIds.Contains(s.UserId.Value) && s.StartTime >= from && s.StartTime < to)
            .Select(s => new { UserId = s.UserId!.Value, s.Id, s.StartTime, s.EndTime })
            .ToListAsync(ct);
        return rows.Select(r => (r.UserId, Shift: new PlannedShift(r.Id, r.StartTime, r.EndTime)))
            .Where(x => remove is null || !remove.Contains(x.Shift.Id))
            .Concat((add ?? []).Where(x => userIds.Contains(x.UserId) && x.Shift.Start >= from && x.Shift.Start < to))
            .ToLookup(x => x.UserId, x => x.Shift);
    }

    // Kişiye bu vardiyalar verilirse doğacak kanun uyarıları (verilen vardiyaların payı olanlar).
    public static async Task<List<LaborIssue>> ForAssignmentAsync(
        IShiftDbContext db, Guid userId, IReadOnlyCollection<PlannedShift> incoming,
        IReadOnlyCollection<Guid>? leaving, CancellationToken ct)
    {
        if (incoming.Count == 0) return [];
        var ids = incoming.Select(s => s.Id).ToHashSet();
        var issues = await EvaluateAsync(db, [userId], incoming.Min(s => s.Start), incoming.Max(s => s.End), ct,
            incoming.Select(s => (userId, s)).ToList(), ids.Concat(leaving ?? []).ToHashSet());
        return issues.Select(i => i.Issue).Where(i => i.ShiftIds.Any(ids.Contains)).ToList();
    }

    public static bool Covers(LaborRuleReason r, PersonIssue i)
        => r.UserId == i.UserId && r.Rule == i.Issue.Rule && r.Period == i.Issue.Period && r.Value >= i.Issue.Value;

    public static async Task<List<LaborRuleReason>> ReasonsAsync(
        IShiftDbContext db, IReadOnlyCollection<PersonIssue> issues, CancellationToken ct)
    {
        if (issues.Count == 0) return [];
        var users = issues.Select(i => i.UserId).Distinct().ToList();
        var min = issues.Min(i => i.Issue.Period);
        var max = issues.Max(i => i.Issue.Period);
        return await db.LaborRuleReasons
            .Where(r => users.Contains(r.UserId) && r.Period >= min && r.Period <= max)
            .OrderByDescending(r => r.CreatedAt).ToListAsync(ct);
    }

    // Yayınlama kapısı: kanun sınırını aşan vardiya gerekçesiz yayınlanamaz.
    // Gerekçe geldiyse eksik uyarıların hepsine yazılır (çağıran SaveChanges yapar).
    public static async Task RequireReasonsAsync(
        IShiftDbContext db, Guid? currentUserId, Guid branchId,
        IReadOnlyCollection<Shift.Domain.Entities.Shift> publishing, string? reason, CancellationToken ct)
    {
        var assigned = publishing.Where(s => s.UserId != null).ToList();
        if (assigned.Count == 0) return;
        var ids = assigned.Select(s => s.Id).ToHashSet();
        var issues = (await EvaluateAsync(db, assigned.Select(s => s.UserId!.Value).Distinct().ToList(),
                assigned.Min(s => s.StartTime), assigned.Max(s => s.EndTime), ct))
            .Where(i => i.Issue.NeedsReason && i.Issue.ShiftIds.Any(ids.Contains)).ToList();
        var known = await ReasonsAsync(db, issues, ct);
        var missing = issues.Where(i => !known.Any(r => Covers(r, i))).ToList();
        if (missing.Count == 0) return;

        if (string.IsNullOrWhiteSpace(reason))
            throw new InvalidOperationException(
                $"Yayınlamadan önce {missing.Count} kanun uyarısı için gerekçe yaz. İlki: {missing[0].Issue.Message}");
        foreach (var i in missing) db.LaborRuleReasons.Add(NewReason(i, branchId, currentUserId, reason));
    }

    public static LaborRuleReason NewReason(PersonIssue i, Guid branchId, Guid? currentUserId, string reason) => new()
    {
        BranchId = branchId,
        UserId = i.UserId,
        Rule = i.Issue.Rule,
        Period = i.Issue.Period,
        Value = i.Issue.Value,
        Message = i.Issue.Message,
        Reason = reason.Trim(),
        CreatedByUserId = currentUserId ?? throw new UnauthorizedAccessException("Oturum bulunamadı.")
    };

    private static DateTime Utc(DateOnly d) => d.ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc);
}
