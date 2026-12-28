namespace Shift.Application.Common.Services;

// İşletmenin duvar saati. Vardiyalar duvar saati olarak saklanıyor (09:00 vardiya = 09:00,
// UTC etiketli); puantaj da aynı eksende olmalı, yoksa geç kalma/tolerans hesabı 3 saat kayar.
// Giriş-çıkış "şimdi"si bu yüzden İstanbul duvar saatinden alınır (UTC etiketli).
public static class BusinessTime
{
    private static readonly TimeZoneInfo Zone = Resolve();

    public static DateTime Now() => FromUtc(DateTime.UtcNow);

    // İş günü 06:00'da döner: gece yarısından sonraki saatler önceki güne aittir.
    public static DateOnly DayOf(DateTime wall) => DateOnly.FromDateTime(wall.AddHours(-6));

    // Gerçek UTC anı → duvar saati (UTC etiketli).
    public static DateTime FromUtc(DateTime utc)
        => DateTime.SpecifyKind(TimeZoneInfo.ConvertTimeFromUtc(utc, Zone), DateTimeKind.Utc);

    private static TimeZoneInfo Resolve()
    {
        foreach (var id in new[] { "Europe/Istanbul", "Turkey Standard Time" })
        {
            try { return TimeZoneInfo.FindSystemTimeZoneById(id); } catch (TimeZoneNotFoundException) { }
        }
        return TimeZoneInfo.CreateCustomTimeZone("TR", TimeSpan.FromHours(3), "TR", "TR");
    }
}
