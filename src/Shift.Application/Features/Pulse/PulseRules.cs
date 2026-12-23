using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Authorization;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;
using Shift.Domain.Entities;

namespace Shift.Application.Features.Pulse;

public static class PulseRules
{
    public const int AskHours = 24;         // çıkıştan sonra bu kadar süre sorulur, değiştirilebilir
    public const double MinHours = 1;       // yanlışlıkla basılan giriş-çıkış için sorulmaz
    public const double MaxHours = 16;      // unutulup sonradan kapatılan çıkış vardiya sayılmaz
    public const double LowDay = 3;         // günün ortalaması bunun altındaysa plana bakılır
    public const int WatchAnswers = 3, WatchDays = 60, WatchScore = 2;   // son üç cevabının üçü de zor olan kişi

    public static bool Counts(DateTime checkIn, DateTime? checkOut)
        => checkOut is { } o && (o - checkIn).TotalHours is >= MinHours and <= MaxHours;

    // Sahip hepsini görür. Şubede nabza bakanlar "yalnız sahip" işaretlileri ve sahibe bağlı olanların cevaplarını görmez.
    public static IQueryable<ShiftPulse> VisibleTo(this IQueryable<ShiftPulse> pulses, IShiftDbContext db, AccessScope me)
        => me.IsOwner ? pulses : pulses.Where(p => !p.OwnerOnly && p.UserId != me.UserId
            && (p.User.CustomRole == null || p.User.CustomRole.UnderManager)
            && !db.UserRoles.Any(r => r.UserId == p.UserId && r.Role.Type <= RoleType.Manager));

    public static async Task<bool> EnabledAsync(IShiftDbContext db, CancellationToken ct)
        => (await db.OvertimeSettings.FirstOrDefaultAsync(ct) ?? new Domain.Entities.OvertimeSettings()).PulseEnabled;

    public sealed record Worked(Guid ClockId, Guid UserId, string Name, Guid BranchId, string BranchName, DateOnly Day);

    /// Kişinin nabız sorulabilecek son vardiyası; yoksa null.
    public static async Task<Worked?> LastShiftAsync(IShiftDbContext db, Guid userId, CancellationToken ct)
    {
        var since = BusinessTime.Now().AddHours(-AskHours);
        var clocks = await db.TimeClocks.Where(t => t.UserId == userId && t.CheckOutTime >= since)
            .OrderByDescending(t => t.CheckOutTime)
            .Select(t => new
            {
                t.Id, t.UserId, t.User.FullName, t.BranchId, Branch = t.Branch.Name, t.CheckInTime, t.CheckOutTime,
                Start = db.Shifts.Where(s => s.Id == t.ShiftId).Select(s => (DateTime?)s.StartTime).FirstOrDefault()
            }).ToListAsync(ct);
        return clocks.Where(t => Counts(t.CheckInTime, t.CheckOutTime))
            .Select(t => new Worked(t.Id, t.UserId, t.FullName, t.BranchId, t.Branch, DateOnly.FromDateTime(t.Start ?? t.CheckInTime)))
            .FirstOrDefault();
    }
}
