using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Authorization;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;
using Shift.Application.Features.ShiftNotes;
using Shift.Application.Features.TimeClocks;
using Shift.Domain.Entities;

namespace Shift.Application.Features.DayClosing;

// Günün açıkta kalan işleri. Hepsi hesaplanır (kapanışa tamamı yazılır); okuyana yetkisine göre süzülür (For).
internal static class DayItems
{
    public const int MaxRows = 20;
    private const int NoShowAfterMinutes = 15;   // otomatik "gelmedi" haberiyle aynı pay

    // Açık iş sayısı; yarının çizelgesi bilgi satırıdır, sayılmaz.
    public static int OpenCount(IEnumerable<DayItem> items) => items.Where(i => i.Key != "tomorrow").Sum(i => i.Count);

    public static List<DayItem> For(IEnumerable<DayItem> items, AccessScope me)
    {
        var result = new List<DayItem>();
        foreach (var item in items)
        {
            var needs = item.Key switch
            {
                "openClocks" or "pendingClocks" or "noShows" => Permission.TimeClock,
                "tasks" => Permission.Tasks,
                "tomorrow" => Permission.Schedule,
                _ => Permission.None
            };
            if (needs != Permission.None && !me.Can(needs)) continue;
            if (item.RestrictedCount == 0 || me.Can(Permission.ManagerNotes))
            {
                result.Add(item);
                continue;
            }
            var rows = item.Rows.Where(r => !r.Restricted || r.AuthorId == me.UserId).ToList();
            var count = item.Count - item.RestrictedCount + rows.Count(r => r.Restricted);
            result.Add(new DayItem { Key = item.Key, Count = count, Ok = count == 0, Rows = rows });
        }
        return result;
    }

    // Günü geçmiş ya da o güne tarihli bitmemiş görevler (kapanışta ertesi güne taşınanlar da bunlar).
    public static IQueryable<TaskItem> OpenTasks(IShiftDbContext db, Guid branchId, DateOnly date)
    {
        var end = date.AddDays(1).ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc);
        return db.Tasks.Where(t => t.BranchId == branchId && t.Status != TaskItemStatus.Done && t.DueDate != null && t.DueDate < end);
    }

    public static async Task<List<DayItem>> BuildAsync(IShiftDbContext db, Guid branchId, DateOnly date, CancellationToken ct)
    {
        var now = BusinessTime.Now();
        var from = date.ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc);
        var to = from.AddDays(1);

        // Giriş, bağlı olduğu vardiyanın gününe; vardiyasız giriş iş gününe sayılır.
        var waiting = ClockPending.Listed(db);
        var clocks = (await db.TimeClocks
                .Where(t => t.BranchId == branchId && t.CheckInTime < to.AddDays(1)
                    && (t.CheckInTime >= from.AddDays(-1) || t.CheckOutTime == null || waiting.Contains(t.Id)))
                .OrderBy(t => t.CheckInTime)
                .Select(t => new
                {
                    t.Id, t.UserId, Name = t.User.FullName, t.CheckInTime, t.CheckOutTime, t.ShiftId,
                    t.CheckInPending, t.CheckOutPending, LateLeave = t.LateLeaveFrom != null && t.LateLeaveApproved == null,
                    BreakEnd = t.Breaks.Any(b => b.EndPending), BreakAsked = t.Breaks.Any(b => b.StartTime == null && b.RejectedAt == null),
                    ShiftStart = db.Shifts.Where(s => s.Id == t.ShiftId).Select(s => (DateTime?)s.StartTime).FirstOrDefault()
                }).ToListAsync(ct))
            .Select(t => (Clock: t, Day: t.ShiftStart is { } start ? DateOnly.FromDateTime(start) : BusinessTime.DayOf(t.CheckInTime)))
            .ToList();

        // Önceki günlerden unutulan çıkışlar da hâlâ açıktır.
        var open = clocks.Where(c => c.Day <= date && c.Clock.CheckOutTime == null)
            .Select(c => Row(c.Clock.Id, c.Clock.Name,
                $"Giriş {c.Clock.CheckInTime:HH:mm}" + (c.Day == date ? "" : $" · {DateText.Days(c.Day, c.Day)}"))).ToList();

        // Karar bekleyen önceki günlerin kayıtları da hâlâ açıktır.
        var pending = new List<DayRow>();
        foreach (var (t, day) in clocks.Where(c => c.Day <= date))
        {
            var what = t.CheckInPending ? "Giriş onayı" : t.CheckOutPending ? "Çıkış onayı" : t.LateLeave ? "Geç çıkış"
                : t.BreakEnd ? "Moladan dönüş" : t.BreakAsked ? "Mola isteği" : null;
            if (what is not null) pending.Add(Row(t.Id, t.Name, day == date ? what : $"{what} · {DateText.Days(day, day)}"));
        }

        // Puantajı hiç kullanmayan şubede kimse "gelmedi" sayılmaz.
        var noShows = new List<DayRow>();
        var since = from.AddDays(-30);
        if (await db.TimeClocks.AnyAsync(t => t.BranchId == branchId && t.CheckInTime >= since && t.CheckInTime < to.AddDays(1), ct))
        {
            var due = now.AddMinutes(-NoShowAfterMinutes);
            var shifts = await db.Shifts
                .Where(s => s.BranchId == branchId && s.UserId != null && ShiftMatcher.Assigned.Contains(s.Status)
                    && s.StartTime >= from && s.StartTime < to && s.StartTime <= due)
                .OrderBy(s => s.StartTime)
                .Select(s => new { s.Id, UserId = s.UserId!.Value, Name = s.User!.FullName, s.StartTime, s.EndTime }).ToListAsync(ct);
            var users = shifts.Select(s => s.UserId).Distinct().ToList();
            var onLeave = (await db.TimeOffRequests
                .Where(r => r.Status == TimeOffStatus.Approved && r.StartDate <= date && r.EndDate >= date)
                .Select(r => r.UserId).ToListAsync(ct)).ToHashSet();
            // Başka şubeden giriş yapan da gelmiştir.
            var earliest = from.AddHours(-2);
            var latest = to.AddDays(1);
            var entries = await db.TimeClocks.Where(t => users.Contains(t.UserId) && t.CheckInTime >= earliest && t.CheckInTime < latest)
                .Select(t => new { t.UserId, t.ShiftId, t.CheckInTime }).ToListAsync(ct);
            noShows = shifts
                .Where(s => !onLeave.Contains(s.UserId) && !entries.Any(t => t.UserId == s.UserId
                    && (t.ShiftId == s.Id || t.CheckInTime >= s.StartTime.AddHours(-2) && t.CheckInTime < s.EndTime)))
                .Select(s => Row(s.Id, s.Name, $"{s.StartTime:HH:mm}–{s.EndTime:HH:mm}")).ToList();
        }

        var lists = (await db.ChecklistRuns.Where(r => r.BranchId == branchId && r.RunDate == date && r.CompletedAt == null)
                .OrderBy(r => r.Type).ThenBy(r => r.ChecklistName)
                .Select(r => new { r.Id, r.ChecklistName, Done = r.Items.Count(i => i.IsChecked || i.IsSkipped), Total = r.Items.Count })
                .ToListAsync(ct))
            .Select(r => Row(r.Id, r.ChecklistName, $"{r.Done}/{r.Total}")).ToList();

        var tasks = (await OpenTasks(db, branchId, date)
                .OrderByDescending(t => t.Priority).ThenBy(t => t.DueDate)
                .Select(t => new
                {
                    t.Id, t.Title, Due = t.DueDate!.Value,
                    Who = t.AssignedUser != null ? t.AssignedUser.FullName : t.AssignedPosition != null ? t.AssignedPosition.Name : null
                }).ToListAsync(ct))
            .Select(t =>
            {
                var due = DateOnly.FromDateTime(t.Due);
                var who = t.Who ?? "Atanmamış";
                return Row(t.Id, t.Title, due == date ? who : $"{who} · {DateText.Days(due, due)}");
            }).ToList();

        var notes = (await db.ShiftNotes
                .Where(n => n.BranchId == branchId && n.NoteDate <= date && NoteRules.Tracked.Contains(n.Category)
                    && n.ResolvedAt == null && (n.Task == null || n.Task.Status != TaskItemStatus.Done))
                .OrderBy(n => n.ManagersOnly).ThenByDescending(n => n.NoteDate).ThenByDescending(n => n.CreatedAt)
                .Select(n => new { n.Id, n.Category, n.Subject, n.Content, n.NoteDate, n.ManagersOnly, n.CreatedByUserId })
                .ToListAsync(ct))
            .Select(n => new DayRow
            {
                RefId = n.Id,
                Text = n.Subject ?? (n.Content.Length > 80 ? n.Content[..80] + "…" : n.Content),
                Detail = $"{NoteRules.Label(n.Category)} · {DateText.Days(n.NoteDate, n.NoteDate)}",
                Restricted = n.ManagersOnly,
                AuthorId = n.CreatedByUserId
            }).ToList();

        var noteItem = Item("notes", notes);
        noteItem.RestrictedCount = notes.Count(n => n.Restricted);

        return
        [
            Item("openClocks", open), Item("pendingClocks", pending), Item("noShows", noShows),
            Item("checklists", lists), Item("tasks", tasks), noteItem,
            await TomorrowAsync(db, branchId, date, ct)
        ];
    }

    private static async Task<DayItem> TomorrowAsync(IShiftDbContext db, Guid branchId, DateOnly date, CancellationToken ct)
    {
        var from = date.AddDays(1).ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc);
        var to = from.AddDays(1);
        var shifts = await db.Shifts.Where(s => s.BranchId == branchId && s.StartTime >= from && s.StartTime < to)
            .Select(s => new { s.UserId, s.StartTime, s.Status }).ToListAsync(ct);
        var live = shifts.Where(s => s.Status != ShiftStatus.Draft).ToList();
        var drafts = shifts.Count - live.Count;
        var openShifts = live.Count(s => s.UserId == null);
        var ok = live.Count > 0 && drafts == 0 && openShifts == 0;
        // Çizelge kullanmayan şubede eksik sayılmaz.
        var since = from.AddDays(-14);
        if (!ok && shifts.Count == 0 && !await db.Shifts.AnyAsync(s => s.BranchId == branchId && s.StartTime >= since && s.StartTime < from, ct))
            ok = true;
        return new DayItem
        {
            Key = "tomorrow", Ok = ok, Count = ok ? 0 : Math.Max(1, drafts + openShifts),
            Published = live.Count > 0, DraftCount = drafts, OpenShiftCount = openShifts,
            FirstStart = live.Count > 0 ? live.Min(s => s.StartTime).ToString("HH:mm") : null,
            People = live.Where(s => s.UserId != null).Select(s => s.UserId).Distinct().Count()
        };
    }

    private static DayRow Row(Guid id, string text, string? detail) => new() { RefId = id, Text = text, Detail = detail };

    private static DayItem Item(string key, List<DayRow> rows)
        => new() { Key = key, Count = rows.Count, Ok = rows.Count == 0, Rows = rows.Take(MaxRows).ToList() };
}
