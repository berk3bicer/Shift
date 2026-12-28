using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;
using Shift.Domain.Entities;

namespace Shift.Application.Features.ShiftNotes;

// Deftere not ekler ve ilgili yöneticilere haber verir (not yazma ve gün kapanışı ortak). Kaydetmek çağırana aittir.
internal static class ShiftNoteWriter
{
    public static async Task AddAsync(IShiftDbContext db, ShiftNote note, CancellationToken ct)
    {
        var author = note.CreatedByUserId;
        db.ShiftNotes.Add(note);
        var authorName = author.HasValue
            ? await db.Users.Where(u => u.Id == author.Value).Select(u => u.FullName).FirstOrDefaultAsync(ct)
            : null;
        var preview = note.Content.Length > 60 ? note.Content[..60] + "…" : note.Content;
        var head = string.Join(", ", new[] { NoteRules.Label(note.Category), note.Subject }.Where(x => x is not null));
        // Yöneticilere özel notun içeriği telefonun kilit ekranına düşmesin.
        var text = note.ManagersOnly ? string.Join(", ", new[] { head, "yöneticilere özel" }.Where(x => x != "")) : string.Join(". ", new[] { head, preview }.Where(x => x != ""));
        await Notifier.AddToManagersAsync(db, note.BranchId, author, Permission.ManagerNotes, NotificationType.ShiftNoteAdded,
            $"{authorName ?? "Biri"} vardiya defterine not yazdı: {text}", note.Id, ct);
    }
}
