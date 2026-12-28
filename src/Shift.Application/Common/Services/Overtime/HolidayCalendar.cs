namespace Shift.Application.Common.Services.Overtime;

// Türkiye resmi tatilleri (2429 sayılı Kanun). Sabit günler her yıl aynıdır; dini bayramlar
// hesaplanmaz, Diyanet takviminden yıl yıl girilir. Yeni yıl açıklanınca Religious tablosuna
// bir satır eklenir (HolidayCalendarTests sonbaharda eksik yılı hatırlatır).
public static class HolidayCalendar
{
    // Arife günleri ve 28 Ekim'de tatil saat 13.00'te başlar.
    private static readonly TimeOnly HalfDayStart = new(13, 0);

    // Yıl → bayramların İLK günleri. Ramazan 3 gün, Kurban 4 gün; bir önceki gün arife.
    private static readonly Dictionary<int, (DateOnly Ramazan, DateOnly Kurban)> Religious = new()
    {
        [2026] = (new(2026, 3, 20), new(2026, 5, 27)),
        [2027] = (new(2027, 3, 9), new(2027, 5, 16)),
    };

    // Dini bayramları girilmiş son yıl. Sonrasında yalnız sabit tatiller tanınır.
    public static int LastReligiousYear => Religious.Keys.Max();

    // Günün tatil başlangıcı: tam gün 00.00, yarım gün 13.00, tatil değilse null.
    public static TimeOnly? StartsAt(DateOnly day)
    {
        if (IsFixedHoliday(day) || IsReligiousHoliday(day)) return TimeOnly.MinValue;
        if (day is { Month: 10, Day: 28 } || IsReligiousHoliday(day.AddDays(1))) return HalfDayStart;
        return null;
    }

    public static bool IsFullHoliday(DateOnly day) => StartsAt(day) == TimeOnly.MinValue;

    // Ulusal bayram ve sabit genel tatil (dinî bayram değil). Yarım gün olan 28 Ekim de buna girer.
    public static bool IsNational(DateOnly day) => IsFixedHoliday(day) || day is { Month: 10, Day: 28 };

    // [from, to) içinde resmi tatile düşen süre (saat).
    public static double OverlapHours(DateTime from, DateTime to)
    {
        double total = 0;
        for (var day = DateOnly.FromDateTime(from); day <= DateOnly.FromDateTime(to); day = day.AddDays(1))
        {
            if (StartsAt(day) is not { } start) continue;
            var a = day.ToDateTime(start, DateTimeKind.Utc);
            var b = day.AddDays(1).ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc);
            if (from > a) a = from;
            if (to < b) b = to;
            if (b > a) total += (b - a).TotalHours;
        }
        return total;
    }

    private static bool IsFixedHoliday(DateOnly d) => (d.Month, d.Day) is
        (1, 1) or (4, 23) or (5, 1) or (5, 19) or (7, 15) or (8, 30) or (10, 29);

    private static bool IsReligiousHoliday(DateOnly d) =>
        Religious.TryGetValue(d.Year, out var y)
        && ((d >= y.Ramazan && d < y.Ramazan.AddDays(3)) || (d >= y.Kurban && d < y.Kurban.AddDays(4)));
}
