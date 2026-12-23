using Shift.Application.Common.Authorization;
using Shift.Domain.Entities;

namespace Shift.Application.Features.ShiftNotes;

public static class NoteRules
{
    // Cihazı/ürünü yazılan ve "halloldu" denene kadar açık kalan başlıklar.
    public static readonly NoteCategory[] Tracked = [NoteCategory.Equipment, NoteCategory.Supply];

    public static string? Label(NoteCategory c) => c switch
    {
        NoteCategory.Equipment => "Arıza",
        NoteCategory.Supply => "Biten ürün",
        NoteCategory.Customer => "Müşteri",
        NoteCategory.Incident => "Olay",
        _ => null
    };

    // Yalnız yöneticilere yazılan notu yazan kişi ve yöneticiler görür; defterin geri kalanı ekibe açıktır.
    public static IQueryable<ShiftNote> VisibleTo(this IQueryable<ShiftNote> notes, AccessScope me)
    {
        if (me.Can(Permission.ManagerNotes)) return notes;
        var id = me.UserId;
        return notes.Where(n => !n.ManagersOnly || n.CreatedByUserId == id);
    }
}
