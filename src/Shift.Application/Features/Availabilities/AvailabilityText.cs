using Shift.Domain.Entities;

namespace Shift.Application.Features.Availabilities;

// Bildirim ve hata metinlerinde "Salı 09:00–13:00" biçimi.
public static class AvailabilityText
{
    private static readonly string[] Days =
        ["Pazar", "Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi"];

    public static string Slot(Availability a) => $"{Days[(int)a.DayOfWeek]} {a.StartTime:HH\\:mm}–{a.EndTime:HH\\:mm}";

    public static string Slots(IReadOnlyCollection<Availability> items)
    {
        var text = string.Join(", ", items.OrderBy(a => ((int)a.DayOfWeek + 6) % 7).ThenBy(a => a.StartTime).Take(3).Select(Slot));
        return items.Count > 3 ? $"{text} ve {items.Count - 3} gün daha" : text;
    }
}
