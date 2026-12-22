using System.Globalization;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;
using Shift.Application.Common.Services.Overtime;
using Shift.Domain.Entities;
using ShiftEntity = Shift.Domain.Entities.Shift;

namespace Shift.Application.Features.ShiftCover;

// Group: 0 uygun, 1 olabilir (Notes nedenini yazar, yine de sorulabilir), 2 gelemez.
// Answer: null sorulmadı, 0 yanıt bekleniyor, 2 gelemiyor.
public record CoverCandidateDto(
    Guid UserId, string FullName, string? PositionName, int Group, IReadOnlyList<string> Notes,
    decimal WeekHours, decimal WeekHoursAfter, bool CanAsk, int? Answer);

// AskBlocked: neden ekibe sorulamıyor (null = sorulabilir). CanAssign: listeden doğrudan atanabilir mi.
public record CoverDto(
    Guid ShiftId, DateTime StartTime, DateTime EndTime, string PositionName, string? CurrentUserName,
    string? AskBlocked, bool CanAssign, bool IsOpen, string? Note, IReadOnlyList<CoverCandidateDto> Candidates);

public record OpenCoverDto(Guid ShiftId, DateTime StartTime, int Asked, int Waiting);

public record MyCoverOfferDto(
    Guid Id, string BranchName, string PositionName, string? PositionColor,
    DateTime StartTime, DateTime EndTime, string? Note);

internal static class CoverRules
{
    private static readonly CultureInfo Turkish = CultureInfo.GetCultureInfo("tr-TR");

    public static string When(DateTime start, DateTime end)
        => $"{start.ToString("d MMMM dddd", Turkish)} {start:HH:mm}–{end:HH:mm}";

    // Teklif hâlâ geçerli mi? Vardiya sorulduğu haldeyse, bitmediyse ve asıl kişi bu arada gelmediyse.
    public static IQueryable<CoverRequest> Live(IShiftDbContext db, DateTime now) => db.CoverRequests
        .Where(r => r.Status == CoverStatus.Open && r.Shift.Status != ShiftStatus.Draft
                 && r.Shift.UserId == r.FromUserId && r.Shift.StartTime == r.StartTime && r.Shift.EndTime == r.EndTime
                 && r.Shift.EndTime > now
                 && !db.TimeClocks.Any(t => t.ShiftId == r.ShiftId && t.UserId == r.FromUserId));

    public static string RuleNote(LaborRule rule) => rule switch
    {
        LaborRule.DailyLimit => "Günlük 11 saati aşar",
        LaborRule.NightLimit => "Gece 7,5 saati aşar",
        LaborRule.RestBetween => "Diğer vardiyasıyla arası 11 saatten az",
        LaborRule.WeeklyRest => "Hafta tatili kalmaz",
        LaborRule.WeeklyHours => "Fazla mesaiye girer",
        LaborRule.AnnualOvertime => "Yıllık 270 saat fazla mesaiyi aşar",
        _ => "Kanun sınırını aşar"
    };

    public static int Mask(IEnumerable<LaborIssue> issues)
        => issues.Where(i => i.NeedsReason).Aggregate(0, (m, i) => m | 1 << (int)i.Rule);

    public record Candidate(CoverCandidateDto Dto, int KnownRules);

    // Şubede çalışan herkes, uygunluk sırasıyla: önce aynı pozisyon, sonra o hafta az saati olan.
    // Kurallar kimseyi elemez, yalnız nedenini yazar; sadece o saatte vardiyası olan ve izinli olan gelemez.
    public static async Task<List<Candidate>> CandidatesAsync(
        IShiftDbContext db, ShiftEntity shift, Guid? me, IReadOnlyDictionary<Guid, CoverAnswer> answers, CancellationToken ct)
    {
        var people = await db.Users
            .Where(u => db.UserBranches.Any(ub => ub.UserId == u.Id && ub.BranchId == shift.BranchId)
                     && u.Id != shift.UserId && (u.IsActive || u.PasswordHash == string.Empty)
                     && !db.UserRoles.Any(ur => ur.UserId == u.Id && ur.Role.Type == RoleType.Owner))
            .Select(u => new { u.Id, u.FullName, u.PositionId, Position = u.Position != null ? u.Position.Name : null, u.IsActive })
            .ToListAsync(ct);
        var ids = people.Select(p => p.Id).ToList();
        var (firstDay, lastDay) = (DateOnly.FromDateTime(shift.StartTime), DateOnly.FromDateTime(shift.EndTime.AddTicks(-1)));

        var week = PayrollWeek.StartOf(firstDay);
        var from = week.ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc);
        var to = from.AddDays(7);
        var until = shift.EndTime > to ? shift.EndTime : to;
        var others = await db.Shifts.AsNoTracking()
            .Where(s => s.UserId != null && ids.Contains(s.UserId.Value) && s.Id != shift.Id
                     && s.EndTime > from.AddDays(-1) && s.StartTime < until)
            .Select(s => new { UserId = s.UserId!.Value, s.Id, s.StartTime, s.EndTime }).ToListAsync(ct);
        var leaves = await db.TimeOffRequests
            .Where(t => ids.Contains(t.UserId) && t.Status != TimeOffStatus.Rejected && t.StartDate <= lastDay && t.EndDate >= firstDay)
            .Select(t => new { t.UserId, t.Status }).ToListAsync(ct);
        var unavailable = await db.Availabilities
            .Where(a => ids.Contains(a.UserId) && a.Status == AvailabilityStatus.Approved).ToListAsync(ct);

        // Vardiyanın sahibi "her an bilen biri olsun" denen bir işi biliyorsa, bilmeyen adayda yazar.
        var needed = await db.TrainingProgresses
            .Where(t => t.UserId == shift.UserId && t.ApprovedAt != null && t.Card.IsActive && t.Card.NeededOnShift
                     && (t.Card.BranchId == null || t.Card.BranchId == shift.BranchId)
                     && (t.Card.PositionId == null || t.Card.PositionId == shift.PositionId))
            .Select(t => new { t.CardId, t.Card.Title }).ToListAsync(ct);
        var neededIds = needed.Select(n => n.CardId).ToList();
        var knows = (await db.TrainingProgresses.Where(t => neededIds.Contains(t.CardId) && t.ApprovedAt != null && ids.Contains(t.UserId))
            .Select(t => new { t.UserId, t.CardId }).ToListAsync(ct)).Select(t => (t.UserId, t.CardId)).ToHashSet();

        var planned = new PlannedShift(shift.Id, shift.StartTime, shift.EndTime);
        var issues = (await LaborCompliance.EvaluateAsync(db, ids, shift.StartTime, shift.EndTime, ct,
                add: ids.Select(id => (id, planned)).ToList(), remove: [shift.Id]))
            .Where(i => i.Issue.ShiftIds.Contains(shift.Id)).ToLookup(i => i.UserId, i => i.Issue);
        var pay = ClockPayRules.From(await db.OvertimeSettings.FirstOrDefaultAsync(ct) ?? new Domain.Entities.OvertimeSettings());
        decimal Hours(IEnumerable<PlannedShift> shifts)
            => LaborRules.WeeklyHours(shifts.OrderBy(s => s.Start).ToList(), pay).Where(w => w.Week == week).Sum(w => w.Hours);

        var result = new List<(Candidate C, bool SamePosition)>();
        foreach (var p in people)
        {
            var mine = others.Where(s => s.UserId == p.Id).Select(s => new PlannedShift(s.Id, s.StartTime, s.EndTime)).ToList();
            var samePosition = p.PositionId == shift.PositionId;
            var notes = new List<string>();
            var group = 1;
            if (mine.Any(s => s.Start < shift.EndTime && s.End > shift.StartTime)) { notes.Add("O saatte vardiyası var"); group = 2; }
            else if (leaves.Any(l => l.UserId == p.Id && l.Status == TimeOffStatus.Approved)) { notes.Add("İzinli"); group = 2; }
            else
            {
                if (!samePosition) notes.Add(p.Position is null ? "Pozisyonu yok" : $"Pozisyonu {p.Position}");
                notes.AddRange(needed.Where(n => !knows.Contains((p.Id, n.CardId))).Select(n => $"Bu işi henüz onaylanmadı: {n.Title}"));
                if (!p.IsActive) notes.Add("Davetini kabul etmedi, uygulamadan sorulamaz");
                if (leaves.Any(l => l.UserId == p.Id)) notes.Add("O gün için izin istedi");
                if (unavailable.FirstOrDefault(a => a.UserId == p.Id && a.Blocks(shift.StartTime, shift.EndTime)) is { } a)
                    notes.Add($"Müsait değil: {a.StartTime:HH\\:mm}–{a.EndTime:HH\\:mm}{(string.IsNullOrWhiteSpace(a.Reason) ? "" : $" ({a.Reason})")}");
                notes.AddRange(issues[p.Id].Select(i => RuleNote(i.Rule)).Distinct());
                if (notes.Count == 0) group = 0;
            }
            result.Add((new Candidate(new CoverCandidateDto(
                p.Id, p.FullName, p.Position, group, notes, Hours(mine), Hours(mine.Append(planned)),
                group < 2 && p.IsActive && p.Id != me,
                answers.TryGetValue(p.Id, out var answer) ? (int)answer : null), Mask(issues[p.Id])), samePosition));
        }
        return result.OrderBy(x => x.C.Dto.Group).ThenByDescending(x => x.SamePosition)
            .ThenBy(x => x.C.Dto.WeekHours).ThenBy(x => x.C.Dto.FullName, StringComparer.Create(Turkish, true))
            .Select(x => x.C).ToList();
    }

    public static async Task<bool> CheckedInAsync(IShiftDbContext db, ShiftEntity shift, CancellationToken ct)
        => shift.UserId is { } owner && await db.TimeClocks.AnyAsync(t => t.ShiftId == shift.Id && t.UserId == owner, ct);

    // Ekibe neden sorulamaz? null = sorulabilir.
    public static string? AskBlocked(ShiftEntity shift, bool checkedIn, DateTime now)
        => shift.EndTime <= now ? "Bu vardiya bitti."
            : checkedIn ? "Vardiyanın sahibi giriş yapmış. Kalan saatler için yeni bir vardiya ekle."
            : shift.Status == ShiftStatus.Draft ? "Taslak vardiya ekibe sorulmaz. Doğrudan atayabilir ya da önce yayınlayabilirsin."
            : null;
}
