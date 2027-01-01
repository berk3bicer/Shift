using System.Globalization;
using System.Security.Cryptography;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Services;
using Shift.Application.Features.Documents;
using Shift.Domain.Entities;
using Shift.Infrastructure.Persistence;

namespace Shift.Infrastructure.Background;

// Otomatik (zamana bağlı) bildirimler. Oturum/tenant bağlamı yok → tüm sorgular
// IgnoreQueryFilters, her kayıtta TenantId AÇIKÇA yazılır. Aynı olay için ikinci kez
// bildirim üretilmez (RelatedEntityId + Type ile tekrar kontrolü).
//   • ShiftReminder  : vardiya başlangıcına ≤60 dk kala → personele (taşınan vardiyada yeniden; izinliye gitmez)
//   • NoShow         : vardiya başlayalı ≥15 dk, giriş yok → şube yöneticilerine
//   • ForgotClockOut : vardiya biteli ≥30 dk, çıkış yok → personele + yöneticilere
//   • PublishReminder: yaklaşan hafta yayınlanmadı → şube yöneticilerine, hafta başına bir kez
//   • ThanksReminder : cuma öğleden sonra, bu hafta kimseye teşekkür edilmediyse → şube yöneticilerine
// "Yöneticiler" = Notifier'daki alıcı kuralı (sahip yalnız seçtiyse ya da müdür yoksa).
//   • BreakLong      : molanın planlanan süresi doldu → personele, mola başına bir kez
//   • BreakOverdue   : süre 1 dk aşıldı, hâlâ dönmedi → şube yöneticilerine, mola başına bir kez
//   • DocumentExpiring: belgenin süresi 30 gün içinde doluyor → sahibe ve belgenin sahibine, bir kez
//   • Kontrol listeleri: günü gelen liste açılır; bitirme saatine yarım saat kala vardiyadakine,
//     yarım saat geçince yöneticilere haber gider (liste başına birer kez)
public static class ReminderSweep
{
    public const int ReminderLeadMinutes = 60;
    public const int NoShowAfterMinutes = 15;
    public const int ForgotOutAfterMinutes = 30;
    public const int OverdueAfterMinutes = 1;

    // now = işletme duvar saati (BusinessTime.Now) — vardiyalarla aynı eksen.
    public static async Task<int> RunAsync(ShiftDbContext db, DateTime now, CancellationToken ct)
    {
        await OpenChecklistsAsync(db, now, ct);
        var added = 0;
        added += await ChecklistNoticesAsync(db, now, ct);
        added += await RemindersAsync(db, now, ct);
        added += await NoShowsAsync(db, now, ct);
        added += await ForgotClockOutsAsync(db, now, ct);
        added += await LongBreaksAsync(db, now, ct);
        added += await PublishRemindersAsync(db, now, ct);
        added += await ThanksRemindersAsync(db, now, ct);
        added += await ExpiringDocumentsAsync(db, now, ct);
        if (added > 0) await db.SaveChangesAsync(ct);
        return added;
    }

    private static async Task<HashSet<Guid>> AlreadyNotifiedAsync(ShiftDbContext db, NotificationType type, List<Guid> ids, CancellationToken ct)
        => (await db.Notifications.IgnoreQueryFilters()
            .Where(n => n.Type == type && n.RelatedEntityId != null && ids.Contains(n.RelatedEntityId.Value))
            .Select(n => n.RelatedEntityId!.Value).ToListAsync(ct)).ToHashSet();

    private static void Add(ShiftDbContext db, Guid tenantId, Guid userId, NotificationType type, string message, Guid related, Guid? branchId)
        => db.Notifications.Add(new Notification
        {
            TenantId = tenantId, UserId = userId, Type = type, Message = message,
            RelatedEntityId = related, BranchId = branchId, IsRead = false
        });

    // Kime gideceği Notifier'da (oturum yok, işletme açıkça verilir). excluded: olayın kendisiyle ilgili olduğu kişi.
    private static Task<List<Guid>> ManagersAsync(ShiftDbContext db, Guid tenantId, Guid branchId, Permission permission,
        CancellationToken ct, Guid? excluded = null)
        => Notifier.RecipientsAsync(db, branchId, permission, excluded, ct, tenantId);

    private static async Task<int> LongBreaksAsync(ShiftDbContext db, DateTime now, CancellationToken ct)
    {
        var open = (await (from b in db.ClockBreaks.IgnoreQueryFilters()
                           join t in db.TimeClocks.IgnoreQueryFilters() on b.TimeClockId equals t.Id
                           where b.EndTime == null && b.RejectedAt == null && b.StartTime != null && b.StartTime < now
                                 && t.CheckOutTime == null && t.RejectedAt == null
                           select new { b.TenantId, b.UserId, b.TimeClockId, b.CreatedAt, b.StartTime, b.TypeName, b.PlannedMinutes, t.BranchId })
                          .ToListAsync(ct))
            .Where(b => b.StartTime!.Value.AddMinutes(b.PlannedMinutes) <= now).ToList();
        if (open.Count == 0) return 0;
        var ids = open.Select(o => o.TimeClockId).ToList();
        var sent = await db.Notifications.IgnoreQueryFilters()
            .Where(n => (n.Type == NotificationType.BreakLong || n.Type == NotificationType.BreakOverdue)
                && n.RelatedEntityId != null && ids.Contains(n.RelatedEntityId.Value))
            .Select(n => new { Id = n.RelatedEntityId!.Value, n.Type, n.CreatedAt }).ToListAsync(ct);
        // Bildirim giriş kaydını gösterir; aynı kayıttaki ikinci mola ayrıdır (bu moladan sonra gitmiş mi).
        bool Told(NotificationType type, Guid clockId, DateTime breakAt)
            => sent.Any(s => s.Type == type && s.Id == clockId && s.CreatedAt >= breakAt);

        var n = 0;
        foreach (var o in open.Where(o => !Told(NotificationType.BreakLong, o.TimeClockId, o.CreatedAt)))
        {
            Add(db, o.TenantId, o.UserId, NotificationType.BreakLong,
                $"{o.TypeName} süren doldu. Döndüysen kaydet.", o.TimeClockId, o.BranchId);
            n++;
        }

        // Yöneticiye süre 1 dk aşılınca. Günler önce açık unutulmuş mola ve salt okunur işletme haber üretmez.
        var late = open.Where(o => o.StartTime!.Value.AddMinutes(o.PlannedMinutes + OverdueAfterMinutes) <= now
            && o.StartTime > now.AddHours(-12) && !Told(NotificationType.BreakOverdue, o.TimeClockId, o.CreatedAt)).ToList();
        if (late.Count == 0) return n;
        var writable = await WritableAsync(db, late.Select(o => o.TenantId).Distinct().ToList(), ct);
        foreach (var o in late.Where(o => writable.Contains(o.TenantId)))
        {
            var name = await db.Users.IgnoreQueryFilters().Where(u => u.Id == o.UserId).Select(u => u.FullName).FirstOrDefaultAsync(ct);
            var due = o.StartTime!.Value.AddMinutes(o.PlannedMinutes);
            foreach (var m in await ManagersAsync(db, o.TenantId, o.BranchId, Permission.TimeClock, ct, o.UserId))
            {
                Add(db, o.TenantId, m, NotificationType.BreakOverdue,
                    $"{name} henüz moladan dönmedi. {o.TypeName} süresi {due:HH:mm} itibarıyla doldu.", o.TimeClockId, o.BranchId);
                n++;
            }
        }
        return n;
    }

    private static async Task<int> RemindersAsync(ShiftDbContext db, DateTime now, CancellationToken ct)
    {
        var shifts = await db.Shifts.IgnoreQueryFilters()
            .Where(s => ShiftMatcher.Assigned.Contains(s.Status) && s.UserId != null
                     && s.StartTime > now && s.StartTime <= now.AddMinutes(ReminderLeadMinutes))
            .Select(s => new { s.Id, s.TenantId, s.BranchId, UserId = s.UserId!.Value, s.StartTime, s.EndTime }).ToListAsync(ct);
        if (shifts.Count == 0) return 0;
        var done = await AlreadyNotifiedAsync(db, NotificationType.ShiftReminder, shifts.Select(s => TurnKey(s.Id, s.UserId, s.StartTime)).ToList(), ct);
        var n = 0;
        foreach (var s in shifts.Where(s => !done.Contains(TurnKey(s.Id, s.UserId, s.StartTime))))
        {
            // İzin girilmiş ama vardiyası planda kalmış kişi işe çağrılmaz.
            if ((await LeaveQuiet.OffAsync(db, [s.UserId], DateOnly.FromDateTime(s.StartTime), ct)).Count > 0) continue;
            Add(db, s.TenantId, s.UserId, NotificationType.ShiftReminder,
                $"{s.StartTime:HH:mm}–{s.EndTime:HH:mm} arası çalışıyorsun.", TurnKey(s.Id, s.UserId, s.StartTime), s.BranchId);
            n++;
        }
        return n;
    }

    private static async Task<int> NoShowsAsync(ShiftDbContext db, DateTime now, CancellationToken ct)
    {
        var shifts = await db.Shifts.IgnoreQueryFilters()
            .Where(s => ShiftMatcher.Assigned.Contains(s.Status) && s.UserId != null
                     && s.StartTime <= now.AddMinutes(-NoShowAfterMinutes)
                     && s.EndTime > now && s.StartTime > now.AddHours(-12))
            .Select(s => new { s.Id, s.TenantId, s.BranchId, UserId = s.UserId!.Value, s.StartTime }).ToListAsync(ct);
        if (shifts.Count == 0) return 0;
        // Süresi biten işletmede giriş kapalıdır: kimse "gelmedi" sayılmaz.
        var ids = shifts.Select(s => s.TenantId).Distinct().ToList();
        var locked = (await db.Tenants.AsNoTracking().Where(t => ids.Contains(t.Id)).ToListAsync(ct))
            .Where(t => !SubscriptionRules.Of(t, DateTime.UtcNow).CanWrite).Select(t => t.Id).ToHashSet();
        shifts.RemoveAll(s => locked.Contains(s.TenantId));
        var done = await AlreadyNotifiedAsync(db, NotificationType.NoShow, shifts.Select(s => TurnKey(s.Id, s.UserId, s.StartTime)).ToList(), ct);
        var n = 0;
        foreach (var s in shifts.Where(s => !done.Contains(TurnKey(s.Id, s.UserId, s.StartTime))))
        {
            // Bu vardiyadan önce/sonra herhangi bir giriş yapıldıysa gelmiş say.
            var clocked = await db.TimeClocks.IgnoreQueryFilters().AnyAsync(t => t.UserId == s.UserId && t.RejectedAt == null
                && (t.ShiftId == s.Id || (t.CheckInTime >= s.StartTime.AddHours(-2) && t.CheckInTime <= now)), ct);
            if (clocked) continue;
            var day = DateOnly.FromDateTime(s.StartTime);
            var onLeave = await db.TimeOffRequests.IgnoreQueryFilters().AnyAsync(r => r.UserId == s.UserId
                && r.Status == TimeOffStatus.Approved && r.StartDate <= day && r.EndDate >= day, ct);
            if (onLeave) continue;
            var name = await db.Users.IgnoreQueryFilters().Where(u => u.Id == s.UserId).Select(u => u.FullName).FirstOrDefaultAsync(ct);
            foreach (var m in await ManagersAsync(db, s.TenantId, s.BranchId, Permission.TimeClock, ct, s.UserId))
            {
                Add(db, s.TenantId, m, NotificationType.NoShow,
                    $"{name} {s.StartTime:HH:mm} vardiyasına henüz giriş yapmadı.", TurnKey(s.Id, s.UserId, s.StartTime), s.BranchId);
                n++;
            }
        }
        return n;
    }

    // Bugün tekrarı olan listeleri, o gün vardiyası olan şubelerde açar. Bitirme saati geçmiş liste
    // açılmaz: öğleden sonra yazılan açılış listesi aynı gün "bitmedi" haberi doğurmasın.
    private static async Task OpenChecklistsAsync(ShiftDbContext db, DateTime now, CancellationToken ct)
    {
        var today = DateOnly.FromDateTime(now);
        var lists = (await db.Checklists.IgnoreQueryFilters().AsNoTracking().Include(c => c.Items)
            .Where(c => c.IsActive && c.Days != 0).ToListAsync(ct)).Where(c => ChecklistPlanner.RunsOn(c.Days, today)).ToList();
        if (lists.Count == 0) return;
        var tenantIds = lists.Select(l => l.TenantId).Distinct().ToList();
        var open = await WritableAsync(db, tenantIds, ct);
        var branches = await db.Branches.IgnoreQueryFilters().Where(b => tenantIds.Contains(b.TenantId) && b.IsActive)
            .Select(b => new { b.Id, b.TenantId }).ToListAsync(ct);
        var listIds = lists.Select(l => l.Id).ToList();
        var exists = (await db.ChecklistRuns.IgnoreQueryFilters().Where(r => listIds.Contains(r.ChecklistId) && r.RunDate == today)
            .Select(r => new { r.ChecklistId, r.BranchId }).ToListAsync(ct)).Select(r => (r.ChecklistId, r.BranchId)).ToHashSet();
        var due = (from l in lists where open.Contains(l.TenantId)
                   from b in branches where b.TenantId == l.TenantId && (l.BranchId == null || l.BranchId == b.Id)
                   where !exists.Contains((l.Id, b.Id)) select (List: l, Branch: b.Id)).ToList();
        if (due.Count == 0) return;
        var shifts = await ChecklistPlanner.LoadAsync(db, due.Select(d => d.Branch).Distinct().ToList(), today, today, ct);
        foreach (var (list, branch) in due)
            if (ChecklistPlanner.For(list, today, shifts[(branch, today)]) is { } plan && now >= plan.OpensAt && now <= plan.DueAt)
                db.ChecklistRuns.Add(ChecklistPlanner.Open(list, branch, today, null));
        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateException)
        {
            // Aynı anda biri listeyi elle başlattı; kalanlar bir dakika sonra açılır.
            db.ChangeTracker.Clear();
        }
    }

    private static async Task<int> ChecklistNoticesAsync(ShiftDbContext db, DateTime now, CancellationToken ct)
    {
        var today = DateOnly.FromDateTime(now);
        var yesterday = today.AddDays(-1);   // kapanış gece yarısını geçebilir
        var runs = await db.ChecklistRuns.IgnoreQueryFilters().AsNoTracking()
            .Where(r => r.CompletedAt == null && (r.RunDate == today || r.RunDate == yesterday) && r.Checklist.Days != 0 && r.Checklist.IsActive)
            .Select(r => new
            {
                r.Id, r.TenantId, r.BranchId, r.RunDate, r.ChecklistName, r.Checklist, Branch = r.Branch.Name,
                Left = r.Items.Count(i => !i.IsChecked && !i.IsSkipped)
            }).ToListAsync(ct);
        if (runs.Count == 0) return 0;
        var open = await WritableAsync(db, runs.Select(r => r.TenantId).Distinct().ToList(), ct);
        runs.RemoveAll(r => !open.Contains(r.TenantId));
        var ids = runs.Select(r => r.Id).ToList();
        var reminded = await AlreadyNotifiedAsync(db, NotificationType.ChecklistDue, ids, ct);
        var missed = await AlreadyNotifiedAsync(db, NotificationType.ChecklistMissed, ids, ct);
        var shifts = await ChecklistPlanner.LoadAsync(db, runs.Select(r => r.BranchId).Distinct().ToList(), yesterday, today, ct);
        var n = 0;
        foreach (var r in runs)
        {
            if (ChecklistPlanner.For(r.Checklist, r.RunDate, shifts[(r.BranchId, r.RunDate)]) is not { } plan) continue;
            if (!reminded.Contains(r.Id) && now >= plan.RemindAt && now < plan.MissedAt)
                foreach (var a in plan.Assignees)
                {
                    Add(db, r.TenantId, a.UserId, NotificationType.ChecklistDue,
                        $"{r.ChecklistName}: {r.Left} madde kaldı. Bitirme saati {plan.DueAt:HH:mm}.", r.Id, r.BranchId);
                    n++;
                }
            if (r.Checklist.NotifyMissed && !missed.Contains(r.Id) && now >= plan.MissedAt && now < plan.MissedAt.AddHours(6))
                foreach (var m in await ManagersAsync(db, r.TenantId, r.BranchId, Permission.Checklists, ct))
                {
                    Add(db, r.TenantId, m, NotificationType.ChecklistMissed,
                        $"{r.Branch}: {r.ChecklistName} bitmedi, {r.Left} madde açık kaldı (bitirme saati {plan.DueAt:HH:mm}).", r.Id, r.BranchId);
                    n++;
                }
        }
        return n;
    }

    // Süresi biten işletme salt okunurdur; ona yeni iş açılmaz.
    private static async Task<HashSet<Guid>> WritableAsync(ShiftDbContext db, List<Guid> tenantIds, CancellationToken ct)
        => (await db.Tenants.AsNoTracking().Where(t => tenantIds.Contains(t.Id)).ToListAsync(ct))
            .Where(t => SubscriptionRules.Of(t, DateTime.UtcNow).CanWrite).Select(t => t.Id).ToHashSet();

    // Yalnız çizelgeyi gerçekten kullanan şubelere (son 14 günde yayınlanmış vardiyası olan), gündüz saatinde.
    private static async Task<int> PublishRemindersAsync(ShiftDbContext db, DateTime now, CancellationToken ct)
    {
        if (now.Hour is < 10 or >= 20) return 0;
        var today = now.Date;
        // İşletmenin seçtiği gün kaçırıldıysa (sunucu kapalıydı) sonraki iki gün de denenir.
        DateTime? Due(int lead) => lead <= 0 ? null : Enumerable.Range(0, 3).Select(k => lead - k).Where(d => d > 0)
            .Select(d => (DateTime?)today.AddDays(d)).FirstOrDefault(m => m!.Value.DayOfWeek == DayOfWeek.Monday);
        if (new[] { 3, 7, 14 }.All(l => Due(l) is null)) return 0;

        var since = now.AddDays(-14);
        var active = await db.Shifts.IgnoreQueryFilters()
            .Where(s => ShiftMatcher.Assigned.Contains(s.Status) && s.StartTime > since && s.StartTime <= now)
            .Select(s => new { s.TenantId, s.BranchId }).Distinct().ToListAsync(ct);
        if (active.Count == 0) return 0;
        var tenantIds = active.Select(a => a.TenantId).Distinct().ToList();
        var branchIds = active.Select(a => a.BranchId).ToList();
        var days = await db.OvertimeSettings.IgnoreQueryFilters().Where(o => tenantIds.Contains(o.TenantId))
            .ToDictionaryAsync(o => o.TenantId, o => o.PublishReminderDays, ct);
        var open = await WritableAsync(db, tenantIds, ct);
        var branches = await db.Branches.IgnoreQueryFilters().Where(b => branchIds.Contains(b.Id) && b.IsActive)
            .ToDictionaryAsync(b => b.Id, b => b.Name, ct);

        var defaultDays = new OvertimeSettings().PublishReminderDays;
        var due = active.Where(a => open.Contains(a.TenantId) && branches.ContainsKey(a.BranchId))
            .Select(a => new { a.TenantId, a.BranchId, Monday = Due(days.GetValueOrDefault(a.TenantId, defaultDays)) })
            .Where(a => a.Monday != null)
            .Select(a => new { a.TenantId, a.BranchId, Monday = a.Monday!.Value, Key = WeekKey(a.BranchId, a.Monday.Value) }).ToList();
        if (due.Count == 0) return 0;
        var done = await AlreadyNotifiedAsync(db, NotificationType.PublishReminder, due.Select(d => d.Key).ToList(), ct);
        var n = 0;
        foreach (var d in due.Where(d => !done.Contains(d.Key)))
        {
            var end = d.Monday.AddDays(7);
            var week = await db.Shifts.IgnoreQueryFilters()
                .Where(s => s.BranchId == d.BranchId && s.StartTime >= d.Monday && s.StartTime < end)
                .Select(s => s.Status).ToListAsync(ct);
            if (week.Any(s => s != ShiftStatus.Draft)) continue;
            var message = $"{branches[d.BranchId]}: {d.Monday.ToString("d MMMM", Turkish)} haftasının planı henüz yayınlanmadı. "
                + (week.Count > 0 ? $"{week.Count} taslak bekliyor." : "Çizelge boş.");
            foreach (var m in await ManagersAsync(db, d.TenantId, d.BranchId, Permission.Schedule, ct))
            {
                Add(db, d.TenantId, m, NotificationType.PublishReminder, message, d.Key, d.BranchId);
                n++;
            }
        }
        return n;
    }

    // Cuma 15–20 arası, şube başına haftada bir. Ekibin en az üç vardiya bitirdiği şubeye gider.
    private static async Task<int> ThanksRemindersAsync(ShiftDbContext db, DateTime now, CancellationToken ct)
    {
        if (now.DayOfWeek != DayOfWeek.Friday || now.Hour is < 15 or >= 20) return 0;
        var monday = now.Date.AddDays(-4);
        var worked = (await db.TimeClocks.IgnoreQueryFilters()
            .Where(t => t.RejectedAt == null && t.CheckOutTime != null && t.CheckInTime >= monday && t.CheckInTime <= now && t.Branch.IsActive
                     && !db.UserRoles.IgnoreQueryFilters().Any(r => r.UserId == t.UserId && r.Role.Type <= RoleType.Manager))
            .Select(t => new { t.TenantId, t.BranchId, Branch = t.Branch.Name }).ToListAsync(ct))
            .GroupBy(t => (t.TenantId, t.BranchId, t.Branch)).Where(g => g.Count() >= 3)
            .Select(g => (g.Key.TenantId, g.Key.BranchId, g.Key.Branch, Count: g.Count(), Key: WeekKey(g.Key.BranchId, monday))).ToList();
        if (worked.Count == 0) return 0;
        var tenantIds = worked.Select(w => w.TenantId).Distinct().ToList();
        var branchIds = worked.Select(w => w.BranchId).ToList();
        var off = (await db.OvertimeSettings.IgnoreQueryFilters().Where(o => tenantIds.Contains(o.TenantId) && !o.ThanksReminder)
            .Select(o => o.TenantId).ToListAsync(ct)).ToHashSet();
        var open = await WritableAsync(db, tenantIds, ct);
        var since = monday.AddHours(-3);   // teşekkürün anı UTC'dir
        var thanked = (await db.ShiftThanks.IgnoreQueryFilters().Where(t => branchIds.Contains(t.BranchId) && t.CreatedAt >= since)
            .Select(t => t.BranchId).ToListAsync(ct)).ToHashSet();
        var done = await AlreadyNotifiedAsync(db, NotificationType.ThanksReminder, worked.Select(w => w.Key).ToList(), ct);
        var n = 0;
        foreach (var w in worked.Where(w => !off.Contains(w.TenantId) && open.Contains(w.TenantId) && !thanked.Contains(w.BranchId) && !done.Contains(w.Key)))
        {
            foreach (var m in await ManagersAsync(db, w.TenantId, w.BranchId, Permission.Pulse, ct))
            {
                Add(db, w.TenantId, m, NotificationType.ThanksReminder,
                    $"{w.Branch}: ekip bu hafta {w.Count} vardiya bitirdi, henüz kimseye teşekkür edilmedi.", w.Key, w.BranchId);
                n++;
            }
        }
        return n;
    }

    private static readonly CultureInfo Turkish = CultureInfo.GetCultureInfo("tr-TR");

    private static async Task<int> ExpiringDocumentsAsync(ShiftDbContext db, DateTime now, CancellationToken ct)
    {
        if (now.Hour is < 10 or >= 20) return 0;
        var today = DateOnly.FromDateTime(now);
        var limit = today.AddDays(DocumentRules.SoonDays);
        // Tarih yenilenince anahtar değişir; yeni tarih için yeniden hatırlatılır.
        var due = (await db.StaffDocuments.IgnoreQueryFilters()
            .Where(d => d.ExpiresOn != null && d.ExpiresOn >= today && d.ExpiresOn <= limit && (d.Type == null || d.Type.IsActive) && d.User.IsActive)
            .Select(d => new { d.Id, d.TenantId, d.UserId, ExpiresOn = d.ExpiresOn!.Value, Type = d.Type != null ? d.Type.Name : d.Title, d.User.FullName,
                Branches = db.UserBranches.IgnoreQueryFilters().Where(ub => ub.UserId == d.UserId).Select(ub => ub.BranchId).ToList() }).ToListAsync(ct))
            .Select(d => (Doc: d, Key: WeekKey(d.Id, d.ExpiresOn.ToDateTime(default)))).ToList();
        if (due.Count == 0) return 0;
        var open = await WritableAsync(db, due.Select(d => d.Doc.TenantId).Distinct().ToList(), ct);
        var done = await AlreadyNotifiedAsync(db, NotificationType.DocumentExpiring, due.Select(d => d.Key).ToList(), ct);
        var n = 0;
        foreach (var (doc, key) in due.Where(d => open.Contains(d.Doc.TenantId) && !done.Contains(d.Key)))
        {
            var day = doc.ExpiresOn.ToString("d MMMM", Turkish);
            // Belge kişinindir; tek şubede çalışıyorsa Belgeler o şubeyle açılır.
            var branchId = doc.Branches is [var only] ? only : (Guid?)null;
            var owners = await db.UserRoles.IgnoreQueryFilters().Where(r => r.TenantId == doc.TenantId && r.Role.Type == RoleType.Owner)
                .Select(r => r.UserId).ToListAsync(ct);
            foreach (var o in owners) Add(db, doc.TenantId, o, NotificationType.DocumentExpiring, $"{doc.FullName}: {doc.Type} {day} günü doluyor.", key, branchId);
            Add(db, doc.TenantId, doc.UserId, NotificationType.DocumentExpiring, $"{doc.Type} belgenin süresi {day} günü doluyor. Yenisini işletmene ver.", key, branchId);
            n += owners.Count + 1;
        }
        return n;
    }

    // Şube + hafta (ya da belge + tarih) için her zaman aynı kimlik: aynı şey için ikinci hatırlatma gitmesin.
    private static Guid WeekKey(Guid id, DateTime day)
        => new(MD5.HashData([.. id.ToByteArray(), .. BitConverter.GetBytes(day.Ticks)]));

    // Vardiya + kişi + başlangıç: vardiya taşınır ya da başkasına verilirse yeni hâli için yeniden haber gider.
    private static Guid TurnKey(Guid shiftId, Guid userId, DateTime start)
        => new(MD5.HashData([.. shiftId.ToByteArray(), .. userId.ToByteArray(), .. BitConverter.GetBytes(start.Ticks)]));

    private static async Task<int> ForgotClockOutsAsync(ShiftDbContext db, DateTime now, CancellationToken ct)
    {
        var open = await db.TimeClocks.IgnoreQueryFilters()
            .Where(t => t.CheckOutTime == null && t.RejectedAt == null)
            .Select(t => new { t.Id, t.TenantId, t.UserId, t.BranchId, t.CheckInTime, t.ShiftId }).ToListAsync(ct);
        if (open.Count == 0) return 0;
        var shiftIds = open.Where(o => o.ShiftId != null).Select(o => o.ShiftId!.Value).Distinct().ToList();
        var ends = (await db.Shifts.IgnoreQueryFilters().Where(s => shiftIds.Contains(s.Id))
            .Select(s => new { s.Id, s.EndTime }).ToListAsync(ct)).ToDictionary(s => s.Id, s => s.EndTime);
        var done = await AlreadyNotifiedAsync(db, NotificationType.ForgotClockOut, open.Select(o => o.Id).ToList(), ct);
        var n = 0;
        foreach (var o in open.Where(o => !done.Contains(o.Id)))
        {
            // Vardiyası varsa bitişinden, yoksa girişten 14 saat sonra "unutulmuş" say.
            var due = o.ShiftId is { } sid && ends.TryGetValue(sid, out var e)
                ? e.AddMinutes(ForgotOutAfterMinutes) : o.CheckInTime.AddHours(14);
            if (now < due) continue;
            var name = await db.Users.IgnoreQueryFilters().Where(u => u.Id == o.UserId).Select(u => u.FullName).FirstOrDefaultAsync(ct);
            Add(db, o.TenantId, o.UserId, NotificationType.ForgotClockOut,
                "Vardiyan bitti ama çıkış yapmadın. Çıkışını yap ya da yöneticine haber ver.", o.Id, o.BranchId);
            n++;
            foreach (var m in await ManagersAsync(db, o.TenantId, o.BranchId, Permission.ClockFix, ct, o.UserId))
            {
                Add(db, o.TenantId, m, NotificationType.ForgotClockOut,
                    $"{name} çıkış yapmadı (giriş {o.CheckInTime:dd.MM HH:mm}). Saati Puantaj'dan düzeltebilirsin.", o.Id, o.BranchId);
                n++;
            }
        }
        return n;
    }
}
