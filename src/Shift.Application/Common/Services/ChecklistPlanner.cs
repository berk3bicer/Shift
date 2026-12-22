using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Domain.Entities;

namespace Shift.Application.Common.Services;

public record DayShift(Guid UserId, string FullName, Guid PositionId, DateTime Start, DateTime End);

// Bir listenin o günkü sahibi ve bitirme saati. Kimseyi kısıtlamaz: şubedeki herkes yine işaretleyebilir.
public record ChecklistPlan(DateTime OpensAt, DateTime DueAt, IReadOnlyList<DayShift> Assignees)
{
    // Hatırlatma bitirme saatinden yarım saat önce, ama kişi işe başlamadan değil.
    public DateTime RemindAt => new[] { DueAt.AddMinutes(-30), Assignees.Min(a => a.Start) }.Max();
    // Yöneticiye haber yarım saat payla gider; beş dakika geciken liste kimseyi rahatsız etmesin.
    public DateTime MissedAt => DueAt.AddMinutes(30);
}

// Tekrarlayan listeyi o günün vardiyasına bağlar. Sonuç saklanmaz, her seferinde çizelgeden hesaplanır:
// vardiya el değiştirince (takas, yerine bul) liste de yeni kişiye geçer.
public static class ChecklistPlanner
{
    // Açılışı/kapanışı yapanlar arasında bu kadar fark aynı ekip sayılır.
    private static readonly TimeSpan SameCrew = TimeSpan.FromMinutes(30);
    // Gece yarısını geçen kapanış: bu saatten önceki bitirme saati ertesi güne aittir.
    public static readonly TimeOnly DayTurn = new(6, 0);

    // Days: 0. bit Pazartesi … 6. bit Pazar. 0 = tekrar yok, elle başlatılır.
    public static bool RunsOn(int days, DateOnly day) => (days & (1 << (((int)day.DayOfWeek + 6) % 7))) != 0;

    public static ChecklistPlan? For(Checklist list, DateOnly day, IEnumerable<DayShift> dayShifts)
    {
        if (!list.IsActive || !RunsOn(list.Days, day)) return null;
        var all = dayShifts.ToList();
        if (all.Count == 0) return null;   // o gün kimse çalışmıyor (kapalı gün)
        // Seçilen pozisyondan kimse yoksa iş ortada kalmasın, o günkü ekibe düşer.
        var crew = all.Where(s => s.PositionId == list.PositionId).ToList();
        if (list.PositionId is null || crew.Count == 0) crew = all;

        var at = list.DueTime is { } t
            ? day.AddDays(t < DayTurn ? 1 : 0).ToDateTime(t, DateTimeKind.Utc) : (DateTime?)null;
        var first = crew.Min(s => s.Start);
        var last = crew.Max(s => s.End);
        var (due, owners) = list.Type switch
        {
            ChecklistType.Opening => (at ?? first.AddHours(1), crew.Where(s => s.Start <= first + SameCrew).ToList()),
            ChecklistType.Closing => (at ?? last, crew.Where(s => s.End >= last - SameCrew).ToList()),
            _ => (at ?? last, at is null ? crew : crew.Where(s => s.Start <= at && s.End >= at).ToList())
        };
        if (owners.Count == 0) owners = crew;
        return new(all.Min(s => s.Start).AddHours(-1), due, owners.DistinctBy(s => s.UserId).ToList());
    }

    // Şubelerin gün gün yayınlanmış vardiyaları (onaylı izindekiler hariç). Şube kimlikleri çağıranda
    // işletmeye göre süzülmüştür; oturumsuz çalışan hatırlatma taraması da bunu kullanır.
    public static async Task<ILookup<(Guid Branch, DateOnly Day), DayShift>> LoadAsync(
        IShiftDbContext db, IReadOnlyCollection<Guid> branchIds, DateOnly from, DateOnly to, CancellationToken ct)
    {
        var start = from.ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc);
        var end = to.AddDays(1).ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc);
        var shifts = await db.Shifts.IgnoreQueryFilters().AsNoTracking()
            .Where(s => branchIds.Contains(s.BranchId) && s.UserId != null && ShiftMatcher.Assigned.Contains(s.Status)
                     && s.StartTime >= start && s.StartTime < end)
            .Select(s => new { s.BranchId, Shift = new DayShift(s.UserId!.Value, s.User!.FullName, s.PositionId, s.StartTime, s.EndTime) })
            .ToListAsync(ct);
        var users = shifts.Select(s => s.Shift.UserId).Distinct().ToList();
        var leaves = await db.TimeOffRequests.IgnoreQueryFilters().AsNoTracking()
            .Where(r => users.Contains(r.UserId) && r.Status == TimeOffStatus.Approved && r.StartDate <= to && r.EndDate >= from)
            .Select(r => new { r.UserId, r.StartDate, r.EndDate }).ToListAsync(ct);
        return shifts
            .Select(s => (s.BranchId, Day: DateOnly.FromDateTime(s.Shift.Start), s.Shift))
            .Where(s => !leaves.Any(l => l.UserId == s.Shift.UserId && l.StartDate <= s.Day && l.EndDate >= s.Day))
            .OrderBy(s => s.Shift.Start).ThenBy(s => s.Shift.FullName)
            .ToLookup(s => (s.BranchId, s.Day), s => s.Shift);
    }

    // Verilen turların planları. Elle başlatılan ya da o gün tekrarı olmayan turun planı yoktur.
    public static async Task<Dictionary<Guid, ChecklistPlan>> ForRunsAsync(
        IShiftDbContext db, IReadOnlyCollection<(Guid RunId, Guid ChecklistId, Guid BranchId, DateOnly Day)> runs, CancellationToken ct)
    {
        if (runs.Count == 0) return [];
        var listIds = runs.Select(r => r.ChecklistId).Distinct().ToList();
        var lists = await db.Checklists.AsNoTracking().Where(c => listIds.Contains(c.Id) && c.Days != 0)
            .ToDictionaryAsync(c => c.Id, ct);
        if (lists.Count == 0) return [];
        var shifts = await LoadAsync(db, runs.Select(r => r.BranchId).Distinct().ToList(),
            runs.Min(r => r.Day), runs.Max(r => r.Day), ct);
        var plans = new Dictionary<Guid, ChecklistPlan>();
        foreach (var r in runs)
            if (lists.TryGetValue(r.ChecklistId, out var list) && For(list, r.Day, shifts[(r.BranchId, r.Day)]) is { } plan)
                plans[r.RunId] = plan;
        return plans;
    }

    // Şablondan o günün turunu açar; maddeler donmuş kopyadır.
    public static ChecklistRun Open(Checklist list, Guid branchId, DateOnly day, Guid? startedBy) => new()
    {
        TenantId = list.TenantId,
        BranchId = branchId,
        ChecklistId = list.Id,
        RunDate = day,
        ChecklistName = list.Name,
        Type = list.Type,
        InLogbook = list.InLogbook,
        StartedByUserId = startedBy,
        Items = list.Items.OrderBy(i => i.SortOrder).Select(Copy).ToList()
    };

    public static ChecklistRunItem Copy(ChecklistItem i) => new()
    {
        TenantId = i.TenantId, Text = i.Text, SortOrder = i.SortOrder, Kind = i.Kind, Unit = i.Unit,
        Min = i.Min, Max = i.Max
    };
}
