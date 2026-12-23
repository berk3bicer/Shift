using System.Globalization;

namespace Shift.Application.Common.Services;

// Bildirimlerde ve ekranlarda geçen Türkçe tarih yazımı (sunucunun dil ayarından bağımsız).
public static class DateText
{
    private static readonly CultureInfo Turkish = CultureInfo.GetCultureInfo("tr-TR");

    // "24 Aralık Perşembe 08:00–16:00"
    public static string Shift(DateTime start, DateTime end)
        => $"{start.ToString("d MMMM dddd", Turkish)} {start:HH:mm}–{end:HH:mm}";

    // "24 Aralık", "24–26 Aralık" ya da "30 Aralık – 2 Ocak"
    public static string Days(DateOnly from, DateOnly to)
    {
        var end = to.ToString("d MMMM", Turkish);
        if (from == to) return end;
        return from.Month == to.Month && from.Year == to.Year
            ? $"{from.Day}–{end}"
            : $"{from.ToString("d MMMM", Turkish)} – {end}";
    }
}
