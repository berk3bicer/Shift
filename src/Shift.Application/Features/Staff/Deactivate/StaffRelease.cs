using Microsoft.EntityFrameworkCore;
using Shift.Application.Common;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;
using Shift.Domain.Entities;

namespace Shift.Application.Features.Staff.Deactivate;

// Ekipten çıkan kişinin elindeki işleri bırakır: başlamamış vardiyalar, bekleyen talepler, bitmemiş görevler.
// Pasifleştirme ve bilgilerini silme ortak kullanır. Kaydetmek çağırana aittir.
internal static class StaffRelease
{
    public static async Task<DeactivateStaffResult> RunAsync(IShiftDbContext db, User user, Guid? decidedBy, CancellationToken ct)
    {
        var opened = await OpenShiftsAsync(db, user, ct);
        await CloseRequestsAsync(db, user, decidedBy, ct);
        return new DeactivateStaffResult(opened, await ReleaseTasksAsync(db, user, ct));
    }

    // Başlamamış vardiyalar sahipsiz kalır (yönetici yerine birini yazar), kişinin bekleyen istekleri kapanır.
    private static async Task<int> OpenShiftsAsync(IShiftDbContext db, User user, CancellationToken ct)
    {
        var now = BusinessTime.Now();
        var shifts = await db.Shifts.Where(s => s.UserId == user.Id && s.StartTime > now).ToListAsync(ct);
        foreach (var shift in shifts)
        {
            await ShiftHandover.CloseOpenAsync(db, shift, null, ct);
            shift.UserId = null;
            shift.UpdatedAt = DateTime.UtcNow;
        }

        foreach (var s in await db.ShiftSwaps.Where(s => s.RequestedByUserId == user.Id && s.Status == SwapStatus.Pending && s.Type == SwapType.Take).ToListAsync(ct))
        {
            s.Status = SwapStatus.Rejected;
            s.UpdatedAt = DateTime.UtcNow;
        }

        foreach (var t in await db.ShiftTrades.Where(t => (t.RequesterUserId == user.Id || t.TargetUserId == user.Id)
                     && (t.Status == TradeStatus.AwaitingColleague || t.Status == TradeStatus.AwaitingManager)).ToListAsync(ct))
        {
            t.Status = TradeStatus.Cancelled;
            t.UpdatedAt = DateTime.UtcNow;
            Notifier.Add(db, t.RequesterUserId == user.Id ? t.TargetUserId : t.RequesterUserId, NotificationType.TradeRejected,
                $"{user.FullName} ile takasın iptal oldu.", t.Id, branchId: t.BranchId);
        }
        return shifts.Count;
    }

    // Bekleyen izin ve müsaitlik talepleri yöneticinin onay kuyruğunda kalmasın. Onaylı izinler geçmiştir, durur.
    private static async Task CloseRequestsAsync(IShiftDbContext db, User user, Guid? decidedBy, CancellationToken ct)
    {
        foreach (var r in await db.TimeOffRequests.Where(r => r.UserId == user.Id && r.Status == TimeOffStatus.Pending).ToListAsync(ct))
        {
            r.Status = TimeOffStatus.Cancelled;
            r.UpdatedAt = DateTime.UtcNow;
        }

        foreach (var p in await db.PayItems.Where(p => p.UserId == user.Id && p.Status == PayItemStatus.Requested).ToListAsync(ct))
        {
            p.Status = PayItemStatus.Cancelled;
            p.UpdatedAt = DateTime.UtcNow;
        }

        foreach (var a in await db.Availabilities.Where(a => a.UserId == user.Id && a.Status == AvailabilityStatus.Pending).ToListAsync(ct))
        {
            a.Status = AvailabilityStatus.Rejected;
            a.DecidedByUserId = decidedBy;
            a.UpdatedAt = DateTime.UtcNow;
        }
    }

    // Bitmemiş görevler "Atanmamış"a döner; yoksa kimsenin ekranında görünmeden beklerler.
    private static async Task<int> ReleaseTasksAsync(IShiftDbContext db, User user, CancellationToken ct)
    {
        var tasks = await db.Tasks.Where(t => t.AssignedUserId == user.Id && t.Status != TaskItemStatus.Done).ToListAsync(ct);
        foreach (var t in tasks)
        {
            t.AssignedUserId = null;
            t.UpdatedAt = DateTime.UtcNow;
        }
        return tasks.Count;
    }
}
