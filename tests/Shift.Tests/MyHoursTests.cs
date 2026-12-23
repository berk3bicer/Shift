using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Services.Overtime;
using Shift.Application.Features.Overtime.Close;
using Shift.Application.Features.Overtime.Mine;
using Shift.Domain.Entities;
using Shift.Infrastructure.Persistence;

namespace Shift.Tests;

// "Saatlerim": personelin gördüğü rakam bordronunkiyle aynı olmalı, başkasınınki görünmemeli.
public class MyHoursTests
{
    private readonly Guid _t = Guid.NewGuid();
    private static readonly DateOnly June = new(2026, 6, 1);
    private ShiftDbContext _db = null!;
    private Guid _me, _other, _owner;

    private async Task SetupAsync(decimal? rate = 100m)
    {
        _db = new ShiftDbContext(
            new DbContextOptionsBuilder<ShiftDbContext>().UseInMemoryDatabase(Guid.NewGuid().ToString()).Options,
            new FakeTenantProvider { CurrentTenantId = _t });
        User Person(string n, decimal? r) => new() { TenantId = _t, FullName = n, Email = n + "@x.com", PasswordHash = "x", HourlyRateOverride = r };
        var (a, b, o) = (Person("Ayşe", rate), Person("Can", 999m), Person("Sahip", null));
        _db.AddRange(a, b, o);
        (_me, _other, _owner) = (a.Id, b.Id, o.Id);
        await _db.SaveChangesAsync();
    }

    private async Task Clock(Guid user, DateOnly day, double? hours)
    {
        var start = day.ToDateTime(new TimeOnly(9, 0), DateTimeKind.Utc);
        _db.Add(new TimeClock { TenantId = _t, UserId = user, BranchId = Guid.NewGuid(), CheckInTime = start, CheckOutTime = hours is { } h ? start.AddHours(h) : null, Method = ClockMethod.QR });
        await _db.SaveChangesAsync();
    }

    private Task<MyHoursDto> Mine(DateOnly? month = null) => new MyHoursHandler(
        _db, new FakeCurrentUserProvider { CurrentUserId = _me }, new OvertimeCalculator(_db)).Handle(new MyHoursQuery(month ?? June), default);

    private Task SetVisible(bool on) => new PayVisibilityHandlers(_db).Handle(new UpdatePayVisibilityCommand(on), default);

    [Fact]
    public async Task Bordroyla_Ayni_Rakam_Ve_Kalemlerin_Toplami_Tutar()
    {
        await SetupAsync(rate: 133.33m);
        _db.Add(new OvertimeSettings { TenantId = _t, WeekendMultiplier = 1.25m });
        for (var i = 0; i < 6; i++) await Clock(_me, June.AddDays(i), 9.17);   // Pzt–Cmt
        await Clock(_other, June, 10);

        var m = await Mine();
        var payroll = await new OvertimeCalculator(_db).CalculateForUserAsync(_me, June, June.AddDays(29), default);

        Assert.Equal((payroll.TotalHours, payroll.OvertimeHours, payroll.GrossAmount), (m.TotalHours, m.OvertimeHours, m.Pay!.Total));
        Assert.True(m.OvertimeHours > 0 && m.Pay.Weekend > 0);
        Assert.Equal(m.Pay.Total, m.Pay.Normal + m.Pay.Overtime + m.Pay.Night + m.Pay.Weekend + m.Pay.Holiday);
        Assert.Equal(Math.Round(m.NormalHours * 133.33m, 2), m.Pay.Normal, 1);
        Assert.False(m.IsClosed);
    }

    [Fact]
    public async Task Sahip_Gizlerse_Tutar_Hic_Gonderilmez_Saat_Kalir()
    {
        await SetupAsync();
        await Clock(_me, June, 8);
        Assert.Equal(800m, (await Mine()).Pay!.Total);   // ayar kaydı yokken açık

        await SetVisible(false);
        var m = await Mine();
        Assert.Equal((8m, false, (MyPayDto?)null), (m.TotalHours, m.PayVisible, m.Pay));

        await SetVisible(true);
        Assert.Equal(800m, (await Mine()).Pay!.Total);
        Assert.Equal(1, await _db.OvertimeSettings.CountAsync());
    }

    [Fact]
    public async Task Kapanan_Ay_Donmus_Rakami_Gosterir_Gizleme_Orada_Da_Gecerli()
    {
        await SetupAsync();
        await Clock(_me, June, 8);
        await new CloseOvertimePeriodHandler(_db, new OvertimeCalculator(_db), new FakeCurrentUserProvider { CurrentUserId = _owner })
            .Handle(new CloseOvertimePeriodCommand(_me, June, June.AddDays(29)), default);
        (await _db.Users.SingleAsync(u => u.Id == _me)).HourlyRateOverride = 200m;   // sonradan zam
        await _db.SaveChangesAsync();

        var m = await Mine();
        Assert.True(m.IsClosed);
        Assert.Equal((800m, 100m), (m.Pay!.Total, m.Pay.HourlyRate));

        await SetVisible(false);
        Assert.Null((await Mine()).Pay);
    }

    [Fact]
    public async Task Ucret_Girilmemisse_Sifir_Degil_Bos_Doner()
    {
        await SetupAsync(rate: null);
        await Clock(_me, June, 8);
        var m = await Mine();
        Assert.Equal((8m, true, (MyPayDto?)null), (m.TotalHours, m.PayVisible, m.Pay));
    }

    [Fact]
    public async Task Ay_Sinirlari_Ve_Onceki_Ay()
    {
        await SetupAsync();
        await Clock(_me, new(2026, 6, 30), 4);
        await Clock(_me, new(2026, 7, 1), 5);
        await Clock(_me, new(2026, 7, 2), null);   // açık kayıt sayılmaz

        var june = await Mine(new(2026, 6, 17));   // ayın hangi günü verilirse verilsin
        Assert.Equal((June, new DateOnly(2026, 6, 30), 4m, false), (june.From, june.To, june.TotalHours, june.HasEarlier));
        var july = await Mine(new(2026, 7, 1));
        Assert.Equal((5m, true), (july.TotalHours, july.HasEarlier));
    }
}
