using System.Linq.Expressions;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;
using Shift.Domain.Entities;

namespace Shift.Application.Features.TimeClocks;

// "Kodu okutamıyorum": kod okutulmadan yapılan giriş ve çıkışın ortak kuralları.
public static class ClockRequests
{
    // Giriş ve çıkışın notu aynı alanda durur (200 karakter).
    public const int NoteLength = 90;

    // Sahibin üstü yok, kaydı beklemez.
    public static async Task<bool> NeedsApprovalAsync(IShiftDbContext db, Guid userId, CancellationToken ct)
        => !await db.UserRoles.AnyAsync(r => r.UserId == userId && r.Role.Type == RoleType.Owner, ct);

    // Mola isteği beklesin mi: karar verecek kimsesi olmayan müdürün molası beklemeden başlar.
    public static async Task<bool> BreakWaitsAsync(IShiftDbContext db, Guid userId, IReadOnlyCollection<Guid> branchIds, CancellationToken ct)
        => await NeedsApprovalAsync(db, userId, ct) && !await Notifier.SelfRunAsync(db, branchIds, userId, ct);

    public static void AddNote(TimeClock record, string? note) => record.RequestNote = Join(record.RequestNote, note);

    public static string? Join(string? first, string? note)
    {
        note = note?.Trim();
        if (string.IsNullOrEmpty(note)) return first;
        return first is null ? note : $"{first} / {note}";
    }

    // Kod okutulmadan yapılan işlem onaya düşer: "Kodu okutamıyorum" ve "Düğmeler" modundaki düğme.
    public static bool IsCodeless(ClockMethod method) => method is ClockMethod.Request or ClockMethod.Manual;

    // Onaya düşen bütün yöntemler: kodsuzlar ve internet yokken telefonda yazılanlar.
    public static bool Waits(ClockMethod method) => IsCodeless(method) || method is ClockMethod.Offline or ClockMethod.OfflineQr;

    private static string How(ClockMethod method) => method switch
    {
        ClockMethod.Manual => "düğmeyle",
        ClockMethod.OfflineQr => "internet yokken kod okutarak",
        ClockMethod.Offline => "internet yokken, kod okutmadan",
        _ => "kod okutmadan"
    };

    // Karar verebilecek kişilere (Notifier'daki alıcı kuralı).
    public static Task NotifyAsync(IShiftDbContext db, TimeClock record, ClockMethod method, string what, string? note, CancellationToken ct)
        => ApproversAsync(db, record, NotificationType.ClockRequested,
            $"{How(method)} {what} Onayını bekliyor.", note, ct);

    // "{Ad} {text} Not: …" — kaydın sahibinin üstüne.
    public static async Task ApproversAsync(IShiftDbContext db, TimeClock record, NotificationType type, string text, string? note, CancellationToken ct)
    {
        var name = await db.Users.Where(u => u.Id == record.UserId).Select(u => u.FullName).FirstOrDefaultAsync(ct);
        note = note?.Trim();
        await Notifier.AddToApproversAsync(db, record.BranchId, [record.UserId], Permission.ClockFix, type,
            $"{name} {text}" + (string.IsNullOrEmpty(note) ? "" : $" Not: {note}"), record.Id, ct);
    }
}

// "Karar bekliyor"un tek tanımı: dönem kapanışı, ay hazırlığı, cetvel ve puantaj listesi buradan okur.
public static class ClockPending
{
    // Dönem kapanışını engelleyenler.
    public static readonly Expression<Func<TimeClock, bool>> Undecided = t => t.CheckInPending || t.CheckOutPending
        || (t.LateLeaveFrom != null && t.LateLeaveApproved == null)
        || t.Breaks.Any(b => b.EndPending);

    // Puantaj'da bekleyenler: yukarıdakiler ve yanıtsız mola istekleri (dönemi engellemez).
    public static IQueryable<Guid> Listed(IShiftDbContext db) => db.TimeClocks.Where(Undecided).Select(t => t.Id)
        .Union(db.ClockBreaks.Where(b => b.StartTime == null && b.RejectedAt == null).Select(b => b.TimeClockId));
}
