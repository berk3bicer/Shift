using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Services.Overtime;
using Shift.Domain.Entities;
using Shift.Infrastructure.Persistence;

namespace Shift.Tests;

// Resmi tatil takvimi (2429 sayılı Kanun) + tatil primi hesabı.
public class HolidayPremiumTests
{
    private static async Task<StaffOvertimeSummary> CalculateAsync(
        DateTime checkIn, double hours, decimal multiplier = 2m, bool onlyAffected = false, decimal weekend = 1m)
    {
        var tenantId = Guid.NewGuid();
        var db = new ShiftDbContext(
            new DbContextOptionsBuilder<ShiftDbContext>().UseInMemoryDatabase(Guid.NewGuid().ToString()).Options,
            new FakeTenantProvider { CurrentTenantId = tenantId });
        var user = new User { FullName = "Personel", Email = "p@x.com", PasswordHash = "x", HourlyRateOverride = 100m };
        db.Users.Add(user);
        db.OvertimeSettings.Add(new OvertimeSettings
        {
            HolidayMultiplier = multiplier, WeekendMultiplier = weekend, PremiumOnlyAffectedHours = onlyAffected
        });
        db.TimeClocks.Add(new TimeClock
        {
            UserId = user.Id, BranchId = Guid.NewGuid(), Method = ClockMethod.QR,
            CheckInTime = checkIn, CheckOutTime = checkIn.AddHours(hours)
        });
        await db.SaveChangesAsync();
        var day = DateOnly.FromDateTime(checkIn);
        return await new OvertimeCalculator(db).CalculateForUserAsync(user.Id, day, day, CancellationToken.None);
    }

    private static DateTime At(int month, int day, int hour) => new(2026, month, day, hour, 0, 0, DateTimeKind.Utc);

    [Fact]
    public async Task Tatilde_Calisana_Prim_Eklenir()
    {
        var r = await CalculateAsync(At(10, 29, 9), 8); // Cumhuriyet Bayramı, Perşembe
        Assert.Equal(800m, r.HolidayPremium);           // 8 sa × 100 × (2−1)
        Assert.Equal(1600m, r.GrossAmount);
    }

    [Fact]
    public async Task Normal_Gunde_Ve_Carpan_Bir_Iken_Prim_Yok()
    {
        Assert.Equal(0m, (await CalculateAsync(At(10, 27, 9), 8)).HolidayPremium);
        Assert.Equal(0m, (await CalculateAsync(At(10, 29, 9), 8, multiplier: 1m)).HolidayPremium);
    }

    // 28 Ekim ve arifede tatil 13.00'te başlar: 09–17 vardiyasının 4 saati primli.
    [Theory]
    [InlineData(10, 28)]
    [InlineData(3, 19)]
    [InlineData(5, 26)]
    public async Task Yarim_Gunde_Yalniz_Ogleden_Sonrasi(int month, int day)
        => Assert.Equal(400m, (await CalculateAsync(At(month, day, 9), 8)).HolidayPremium);

    // 31 Aralık 22.00 – 1 Ocak 06.00: gece yarısından sonraki 6 saat tatil.
    [Fact]
    public async Task Tatile_Sarkan_Gece_Vardiyasi()
        => Assert.Equal(600m, (await CalculateAsync(At(12, 31, 22), 8)).HolidayPremium);

    // 29 Ekim 20.00 – 30 Ekim 04.00: varsayılanda tüm vardiya, ayar açıksa yalnız ilk 4 saat.
    [Fact]
    public async Task Tatilden_Cikan_Gece_Vardiyasi_Ayara_Gore()
    {
        Assert.Equal(800m, (await CalculateAsync(At(10, 29, 20), 8)).HolidayPremium);
        Assert.Equal(400m, (await CalculateAsync(At(10, 29, 20), 8, onlyAffected: true)).HolidayPremium);
    }

    // Hafta sonuna denk gelen tatilde iki prim ayrı kalemler olarak eklenir.
    [Fact]
    public async Task Hafta_Sonu_Tatilinde_Iki_Prim_De_Eklenir()
    {
        var r = await CalculateAsync(At(8, 30, 9), 8, weekend: 1.5m); // 30 Ağustos 2026 Pazar
        Assert.Equal(800m, r.HolidayPremium);
        Assert.Equal(400m, r.WeekendPremium);
        Assert.Equal(2000m, r.GrossAmount);
    }

    [Theory]
    [InlineData(2026, 3, 20, 3)]  // Ramazan
    [InlineData(2026, 5, 27, 4)]  // Kurban
    [InlineData(2027, 3, 9, 3)]
    [InlineData(2027, 5, 16, 4)]
    public void Bayram_Gunleri(int y, int m, int d, int days)
    {
        var first = new DateOnly(y, m, d);
        Assert.Equal(new TimeOnly(13, 0), HolidayCalendar.StartsAt(first.AddDays(-1)));
        for (var i = 0; i < days; i++) Assert.True(HolidayCalendar.IsFullHoliday(first.AddDays(i)));
        Assert.Null(HolidayCalendar.StartsAt(first.AddDays(days)));
    }

    // Hatırlatıcı: Ekim'den sonra gelecek yılın bayramları girilmemişse bu test BİLEREK düşer.
    // Çözüm: HolidayCalendar.Religious tablosuna Diyanet takviminden yeni yılı ekle.
    [Fact]
    public void Gelecek_Yilin_Dini_Bayramlari_Girilmis()
    {
        var needed = DateTime.UtcNow.Month >= 10 ? DateTime.UtcNow.Year + 1 : DateTime.UtcNow.Year;
        Assert.True(HolidayCalendar.LastReligiousYear >= needed,
            $"{needed} yılının dini bayramları HolidayCalendar'a eklenmeli.");
    }
}
