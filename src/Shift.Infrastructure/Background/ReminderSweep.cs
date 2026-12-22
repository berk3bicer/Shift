using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Services;
using Shift.Domain.Entities;
using Shift.Infrastructure.Persistence;

namespace Shift.Infrastructure.Background;

// Otomatik (zamana bağlı) bildirimler. Oturum/tenant bağlamı yok → tüm sorgular
// IgnoreQueryFilters, her kayıtta TenantId AÇIKÇA yazılır. Aynı olay için ikinci kez
// bildirim üretilmez (RelatedEntityId + Type ile tekrar kontrolü).
//   • ShiftReminder  : vardiya başlangıcına ≤60 dk kala → personele
//   • NoShow         : vardiya başlayalı ≥15 dk, giriş yok → şube yöneticilerine
//   • ForgotClockOut : vardiya biteli ≥30 dk, çıkış yok → personele + yöneticilere
public static class ReminderSweep
{
    public const int ReminderLeadMinutes = 60;
    public const int NoShowAfterMinutes = 15;
    public const int ForgotOutAfterMinutes = 30;

    // now = işletme duvar saati (BusinessTime.Now) — vardiyalarla aynı eksen.
    public static async Task<int> RunAsync(ShiftDbContext db, DateTime now, CancellationToken ct)
    {
        var added = 0;
        added += await RemindersAsync(db, now, ct);
        added += await NoShowsAsync(db, now, ct);
        added += await ForgotClockOutsAsync(db, now, ct);
        if (added > 0) await db.SaveChangesAsync(ct);
        return added;
    }

    private static async Task<HashSet<Guid>> AlreadyNotifiedAsync(ShiftDbContext db, NotificationType type, List<Guid> ids, CancellationToken ct)
        => (await db.Notifications.IgnoreQueryFilters()
            .Where(n => n.Type == type && n.RelatedEntityId != null && ids.Contains(n.RelatedEntityId.Value))
            .Select(n => n.RelatedEntityId!.Value).ToListAsync(ct)).ToHashSet();

    private static void Add(ShiftDbContext db, Guid tenantId, Guid userId, NotificationType type, string message, Guid related)
        => db.Notifications.Add(new Notification
        {
            TenantId = tenantId, UserId = userId, Type = type, Message = message,
            RelatedEntityId = related, IsRead = false
        });

    private static async Task<List<Guid>> ManagersAsync(ShiftDbContext db, Guid tenantId, Guid branchId, CancellationToken ct)
    {
        var branchManagers = await db.UserBranches.IgnoreQueryFilters()
            .Where(ub => ub.TenantId == tenantId && ub.BranchId == branchId)
            .Join(db.UserRoles.IgnoreQueryFilters(), ub => ub.UserId, ur => ur.UserId, (ub, ur) => new { ub.UserId, ur.Role.Type })
            .Where(x => x.Type == RoleType.Manager).Select(x => x.UserId).ToListAsync(ct);
        var owners = await db.UserRoles.IgnoreQueryFilters()
            .Where(ur => ur.TenantId == tenantId && ur.Role.Type == RoleType.Owner)
            .Select(ur => ur.UserId).ToListAsync(ct);
        return branchManagers.Union(owners).Distinct().ToList();
    }

    private static async Task<int> RemindersAsync(ShiftDbContext db, DateTime now, CancellationToken ct)
    {
        var shifts = await db.Shifts.IgnoreQueryFilters()
            .Where(s => ShiftMatcher.Assigned.Contains(s.Status) && s.UserId != null
                     && s.StartTime > now && s.StartTime <= now.AddMinutes(ReminderLeadMinutes))
            .Select(s => new { s.Id, s.TenantId, UserId = s.UserId!.Value, s.StartTime }).ToListAsync(ct);
        if (shifts.Count == 0) return 0;
        var done = await AlreadyNotifiedAsync(db, NotificationType.ShiftReminder, shifts.Select(s => s.Id).ToList(), ct);
        var n = 0;
        foreach (var s in shifts.Where(s => !done.Contains(s.Id)))
        {
            Add(db, s.TenantId, s.UserId, NotificationType.ShiftReminder,
                $"Vardiyan {s.StartTime:HH:mm}'de başlıyor.", s.Id);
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
        var done = await AlreadyNotifiedAsync(db, NotificationType.NoShow, shifts.Select(s => s.Id).ToList(), ct);
        var n = 0;
        foreach (var s in shifts.Where(s => !done.Contains(s.Id)))
        {
            // Bu vardiyadan önce/sonra herhangi bir giriş yapıldıysa gelmiş say.
            var clocked = await db.TimeClocks.IgnoreQueryFilters().AnyAsync(t => t.UserId == s.UserId
                && (t.ShiftId == s.Id || (t.CheckInTime >= s.StartTime.AddHours(-2) && t.CheckInTime <= now)), ct);
            if (clocked) continue;
            var day = DateOnly.FromDateTime(s.StartTime);
            var onLeave = await db.TimeOffRequests.IgnoreQueryFilters().AnyAsync(r => r.UserId == s.UserId
                && r.Status == TimeOffStatus.Approved && r.StartDate <= day && r.EndDate >= day, ct);
            if (onLeave) continue;
            var name = await db.Users.IgnoreQueryFilters().Where(u => u.Id == s.UserId).Select(u => u.FullName).FirstOrDefaultAsync(ct);
            foreach (var m in await ManagersAsync(db, s.TenantId, s.BranchId, ct))
            {
                Add(db, s.TenantId, m, NotificationType.NoShow,
                    $"{name} {s.StartTime:HH:mm} vardiyasına henüz giriş yapmadı.", s.Id);
                n++;
            }
        }
        return n;
    }

    private static async Task<int> ForgotClockOutsAsync(ShiftDbContext db, DateTime now, CancellationToken ct)
    {
        var open = await db.TimeClocks.IgnoreQueryFilters()
            .Where(t => t.CheckOutTime == null)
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
                "Vardiyan bitti ama çıkış yapmadın. Çıkışını yap ya da yöneticine haber ver.", o.Id);
            n++;
            foreach (var m in (await ManagersAsync(db, o.TenantId, o.BranchId, ct)).Where(m => m != o.UserId))
            {
                Add(db, o.TenantId, m, NotificationType.ForgotClockOut,
                    $"{name} çıkış yapmadı (giriş {o.CheckInTime:dd.MM HH:mm}). Saati Puantaj'dan düzeltebilirsin.", o.Id);
                n++;
            }
        }
        return n;
    }
}
