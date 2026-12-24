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

    public static void AddNote(TimeClock record, string? note)
    {
        note = note?.Trim();
        if (string.IsNullOrEmpty(note)) return;
        record.RequestNote = record.RequestNote is { } first ? $"{first} / {note}" : note;
    }

    // Karar verebilecek kişilere: yöneticinin isteği sahibe gider.
    public static async Task NotifyAsync(IShiftDbContext db, TimeClock record, string what, string? note, CancellationToken ct)
    {
        var name = await db.Users.Where(u => u.Id == record.UserId).Select(u => u.FullName).FirstOrDefaultAsync(ct);
        note = note?.Trim();
        await Notifier.AddToApproversAsync(db, [record.BranchId], [record.UserId], Permission.ClockFix, NotificationType.ClockRequested,
            $"{name} kod okutmadan {what} Onayını bekliyor." + (string.IsNullOrEmpty(note) ? "" : $" Not: {note}"), record.Id, ct);
    }
}
