using System.Globalization;

namespace Shift.Application.Common.Services;

// Sayı maddesinin sınırı ve hijyen defterinin kapanma kuralı. Sınırı işletme yazar; ürün değer önermez.
public static class Measurements
{
    private static readonly CultureInfo Tr = CultureInfo.GetCultureInfo("tr-TR");

    public static bool IsOut(decimal value, decimal? min, decimal? max) => value < min || value > max;

    public static string Format(decimal value, string? unit)
        => value.ToString("#,0.##", Tr) + (string.IsNullOrEmpty(unit) ? "" : " " + unit);

    public static string Limits(decimal? min, decimal? max, string? unit) => (min, max) switch
    {
        ({ } a, { } b) => $"{Format(a, null)} ile {Format(b, unit)} arası",
        ({ } a, null) => $"en az {Format(a, unit)}",
        (null, { } b) => $"en çok {Format(b, unit)}",
        _ => ""
    };

    // Deftere yazılan liste dünden eskiyse kapanmıştır: kayıt sonradan doldurulamaz, değiştirilemez.
    // Dün açık kalır; gece yarısını geçen kapanış ve sabah tamamlanan eksik işi engellemesin.
    public static void EnsureOpen(bool inLogbook, DateOnly day)
    {
        if (inLogbook && day < DateOnly.FromDateTime(BusinessTime.Now()).AddDays(-1))
            throw new InvalidOperationException("Hijyen defterinde geçmiş günün kaydı değiştirilemez.");
    }
}
