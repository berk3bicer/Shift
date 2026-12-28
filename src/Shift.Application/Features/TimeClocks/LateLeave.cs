using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;
using Shift.Domain.Entities;

namespace Shift.Application.Features.TimeClocks;

// Vardiyasından geç çıkanın vardiya sonrası süresi karar bekler; onaylanana kadar ücrete girmez.
public static class LateLeave
{
    // Art arda gelen vardiyalar tek plan sayılır. Araları bundan uzunsa kişi arada içeride sayılmaz.
    private static readonly TimeSpan MaxGap = TimeSpan.FromHours(1);

    // Tam dakika: ekranda "15 dk" görünen çıkış 15 dakikalık payı aşmış sayılmaz.
    public static int Minutes(DateTime from, DateTime checkOut) => (int)(checkOut - from).TotalMinutes;

    public static string Duration(int minutes) => (minutes / 60, minutes % 60) switch
    {
        (0, var m) => $"{m} dakika",
        (var h, 0) => $"{h} saat",
        (var h, var m) => $"{h} saat {m} dakika"
    };

    public static void Clear(TimeClock record)
    {
        record.LateLeaveFrom = null;
        record.LateLeaveApproved = null;
        record.LateLeaveNote = null;
    }

    // Çıkışı yazılmış kaydı kurala göre işaretler. Sahibin üstü yok, onun süresi beklemez.
    public static async Task CheckAsync(IShiftDbContext db, TimeClock record, CancellationToken ct)
    {
        Clear(record);
        if (record.CheckOutTime is not { } checkOut) return;
        var settings = await db.OvertimeSettings.FirstOrDefaultAsync(ct) ?? new Shift.Domain.Entities.OvertimeSettings();
        if (!settings.RequireLateLeaveApproval) return;
        if (await PlannedEndAsync(db, record, checkOut, ct) is not { } end || Minutes(end, checkOut) <= settings.LateLeaveGraceMinutes) return;
        if (await ClockRequests.NeedsApprovalAsync(db, record.UserId, ct)) record.LateLeaveFrom = end;
    }

    private static async Task<DateTime?> PlannedEndAsync(IShiftDbContext db, TimeClock record, DateTime checkOut, CancellationToken ct)
    {
        if (record.ShiftId is not { } id) return null;
        var first = await db.Shifts.Where(s => s.Id == id).Select(s => new { s.StartTime, s.EndTime }).FirstOrDefaultAsync(ct);
        if (first is null) return null;
        var rest = await db.Shifts
            .Where(s => s.UserId == record.UserId && s.BranchId == record.BranchId && ShiftMatcher.Assigned.Contains(s.Status)
                     && s.StartTime > first.StartTime && s.StartTime < checkOut)
            .OrderBy(s => s.StartTime).Select(s => new { s.StartTime, s.EndTime }).ToListAsync(ct);
        var end = first.EndTime;
        foreach (var s in rest.TakeWhile(s => s.StartTime - end <= MaxGap))
            if (s.EndTime > end) end = s.EndTime;
        return end;
    }

    // Karar verebilecek kişilere (Notifier'daki alıcı kuralı).
    public static async Task NotifyAsync(IShiftDbContext db, TimeClock record, CancellationToken ct, string extra = "")
    {
        var name = await db.Users.Where(u => u.Id == record.UserId).Select(u => u.FullName).FirstOrDefaultAsync(ct);
        await Notifier.AddToApproversAsync(db, record.BranchId, [record.UserId], Permission.ClockFix, NotificationType.LateLeft,
            $"{name} {record.LateLeaveFrom:HH:mm} biten vardiyasından {Duration(Minutes(record.LateLeaveFrom!.Value, record.CheckOutTime!.Value))} geç çıktı. "
            + "Onaylarsan bu süre ücrete girer." + extra, record.Id, ct);
    }
}
