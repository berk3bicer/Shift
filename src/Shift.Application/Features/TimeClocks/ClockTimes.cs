using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;
using Shift.Domain.Entities;

namespace Shift.Application.Features.TimeClocks;

// Yöneticinin elle yazdığı saatlerin (düzeltme ve kayıt ekleme) ortak kuralları.
public static class ClockTimes
{
    public static bool InOrder(DateTime checkIn, DateTime? checkOut) => checkOut is null || checkOut > checkIn;
    public static bool WithinDay(DateTime checkIn, DateTime? checkOut) => checkOut is null || (checkOut.Value - checkIn).TotalHours <= 24;

    // Saatler işletme duvar saatidir; saat dilimi dönüşümü yapılmaz.
    public static DateTime Wall(DateTime t) => DateTime.SpecifyKind(t, DateTimeKind.Utc);

    // Yönetici dakika yazar; kayıtlı saatlerin saniyesi karşılaştırmayı bozmasın.
    public static DateTime Minute(DateTime t) => new(t.Ticks - t.Ticks % TimeSpan.TicksPerMinute, t.Kind);

    public static void EnsureNotFuture(DateTime checkIn, DateTime? checkOut)
    {
        var limit = BusinessTime.Now().AddMinutes(5);
        if (checkOut > limit) throw new InvalidOperationException("Çıkış saati gelecekte olamaz.");
        if (checkIn > limit) throw new InvalidOperationException("Giriş saati gelecekte olamaz.");
    }

    // Aynı kişinin başka kaydıyla çakışamaz; çıkışı olmayan kayıt sonsuza kadar sürüyor sayılır.
    public static async Task EnsureFreeAsync(
        IShiftDbContext db, Guid userId, Guid? recordId, DateTime checkIn, DateTime? checkOut, CancellationToken ct)
    {
        var end = checkOut ?? DateTime.MaxValue;
        if (await db.TimeClocks.AnyAsync(t => t.UserId == userId && t.Id != recordId
                && t.CheckInTime < end && (t.CheckOutTime ?? DateTime.MaxValue) > checkIn, ct))
            throw new InvalidOperationException("Bu saatler kişinin başka bir puantaj kaydıyla çakışıyor.");
    }

    // Saate uyan vardiyayı ve "geç mi" bilgisini kayda yazar.
    public static async Task MatchShiftAsync(IShiftDbContext db, TimeClock record, DateTime checkIn, CancellationToken ct)
    {
        var grace = (await db.OvertimeSettings.FirstOrDefaultAsync(ct))?.LateGraceMinutes ?? 5;
        var (shift, isReturn) = await ShiftMatcher.FindAsync(db, record.UserId, record.BranchId, checkIn, record.Id, ct);
        if (shift?.Id != record.ShiftId)
        {
            // Eski vardiyaya verilmiş geç/erken onayı yeni vardiyaya taşınmaz.
            record.LateApproved = false;
            record.EarlyLeaveApproved = false;
        }
        record.ShiftId = shift?.Id;
        record.IsLate = shift is not null && !isReturn && checkIn > shift.StartTime.AddMinutes(grace);
    }
}
