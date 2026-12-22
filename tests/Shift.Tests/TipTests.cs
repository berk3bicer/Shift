using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Authorization;
using Shift.Application.Common.Exceptions;
using Shift.Application.Common.Services;
using Shift.Application.Features.Tips;
using Shift.Domain.Entities;
using Shift.Infrastructure.Persistence;

namespace Shift.Tests;

// Bahşiş: tek havuz, saat × puan. Paylar toplamı kuruşu kuruşuna havuza eşit; kişi yalnız kendi payını görür.
public class TipTests
{
    private readonly Guid _t = Guid.NewGuid();
    private readonly DateOnly _day = DateOnly.FromDateTime(BusinessTime.Now()).AddDays(-3);
    private ShiftDbContext _db = null!;
    private Guid _branch, _other, _ayse, _can, _komi, _manager, _owner, _bar, _komiPos;

    private async Task SetupAsync()
    {
        _db = new ShiftDbContext(
            new DbContextOptionsBuilder<ShiftDbContext>().UseInMemoryDatabase(Guid.NewGuid().ToString()).Options,
            new FakeTenantProvider { CurrentTenantId = _t });
        var (a, b) = (new Branch { TenantId = _t, Name = "Kadıköy" }, new Branch { TenantId = _t, Name = "Moda" });
        var (bar, komi) = (new Position { TenantId = _t, Name = "Bar" }, new Position { TenantId = _t, Name = "Komi", TipPoints = 0.5m });
        var roles = Enum.GetValues<RoleType>().ToDictionary(r => r, r => new Role { Type = r, Name = r.ToString() });
        _db.AddRange(a, b, bar, komi, new Tenant { Id = _t, Name = "K", PaidUntil = DateTime.UtcNow.AddYears(1) });
        _db.AddRange(roles.Values);
        Guid Person(string n, RoleType r, Guid? position = null)
        {
            var u = new User { TenantId = _t, FullName = n, Email = n + "@x.com", PasswordHash = "x", IsActive = true, PositionId = position };
            _db.AddRange(u, new UserRole { TenantId = _t, UserId = u.Id, RoleId = roles[r].Id });
            if (r != RoleType.Owner) _db.Add(new UserBranch { TenantId = _t, UserId = u.Id, BranchId = a.Id });
            return u.Id;
        }
        (_branch, _other, _bar, _komiPos) = (a.Id, b.Id, bar.Id, komi.Id);
        (_ayse, _can, _komi) = (Person("Ayşe", RoleType.Staff, bar.Id), Person("Can", RoleType.Staff, bar.Id), Person("Deniz", RoleType.Staff, komi.Id));
        (_manager, _owner) = (Person("Müdür", RoleType.Manager), Person("Sahip", RoleType.Owner));
        await _db.SaveChangesAsync();
    }

    private async Task Clock(Guid user, double hours, Guid? branch = null, int dayOffset = 0, bool open = false)
    {
        var start = _day.AddDays(dayOffset).ToDateTime(new TimeOnly(9, 0), DateTimeKind.Utc);
        _db.Add(new TimeClock { TenantId = _t, UserId = user, BranchId = branch ?? _branch, CheckInTime = start, CheckOutTime = open ? null : start.AddHours(hours), Method = ClockMethod.QR });
        await _db.SaveChangesAsync();
    }

    private TipHandlers H(Guid u) => new(_db, new FakeCurrentUserProvider { CurrentUserId = u });
    private Task<TipPreviewDto> Preview() => H(_manager).Handle(new TipPreviewQuery(_branch, _day, _day), default);
    private async Task<List<TipInput>> Inputs() => (await Preview()).People.Select(p => new TipInput(p.UserId, p.Hours, p.Points)).ToList();
    private Task<Guid> Share(decimal amount, List<TipInput> people, Guid? by = null) => H(by ?? _manager).Handle(new DistributeTipsCommand(_branch, _day, _day, amount, people), default);
    private async Task<TipPoolDto> Pool(Guid id) => (await H(_manager).Handle(new TipBoardQuery(_branch), default)).Pools.Single(p => p.Id == id);

    [Theory]
    [InlineData("100", new[] { 1.0, 1.0, 1.0 }, new[] { "34", "33", "33" })]
    [InlineData("100.50", new[] { 1.0, 1.0, 1.0 }, new[] { "33.50", "33.50", "33.50" })]
    [InlineData("0.05", new[] { 1.0, 1.0 }, new[] { "0.03", "0.02" })]
    [InlineData("1000", new[] { 8.0, 4.0, 0.0 }, new[] { "667", "333", "0" })]
    [InlineData("1", new[] { 1.0, 5.0 }, new[] { "0", "1" })]
    public void Paylar_Havuza_Esit(string amount, double[] weights, string[] expected)
    {
        var inv = System.Globalization.CultureInfo.InvariantCulture;
        var shares = TipRules.Split(decimal.Parse(amount, inv), weights.Select(w => (decimal)w).ToList());
        Assert.Equal(expected.Select(e => decimal.Parse(e, inv)), shares);
    }

    [Fact]
    public void Rastgele_Dagitimda_Tek_Kurus_Kaybolmaz()
    {
        var rnd = new Random(7);
        for (var i = 0; i < 500; i++)
        {
            var amount = rnd.Next(1, 5_000_000) / 100m;
            var shares = TipRules.Split(amount, Enumerable.Range(0, rnd.Next(1, 30)).Select(_ => rnd.Next(1, 9000) / 100m * rnd.Next(1, 40) / 4m).ToList());
            Assert.Equal(amount, shares.Sum());
            Assert.All(shares, s => Assert.True(s >= 0));
        }
    }

    [Fact]
    public async Task Saat_Ve_Puana_Gore_Dagitir_Kisi_Yalniz_Kendi_Payini_Gorur()
    {
        await SetupAsync();
        await Clock(_ayse, 8);
        await Clock(_can, 4);
        await Clock(_komi, 8);
        await Clock(_owner, 8);                 // sahip pay almaz
        await Clock(_can, 8, branch: _other);   // başka şube sayılmaz
        await Clock(_can, 8, dayOffset: 1);     // dönem dışı
        var preview = await Preview();
        Assert.Equal([("Ayşe", 8m, 1m), ("Can", 4m, 1m), ("Deniz", 8m, 0.5m), ("Müdür", 0m, 1m)], preview.People.Select(p => (p.Name, p.Hours, p.Points)));

        var id = await Share(1600, await Inputs());
        var pool = await Pool(id);
        Assert.Equal([("Ayşe", 800m), ("Can", 400m), ("Deniz", 400m)], pool.Shares.Select(s => (s.Name, s.Amount)));   // çalışmayan yazılmaz
        Assert.All(pool.Shares, s => Assert.False(s.IsAdjusted));
        var mine = (await H(_komi).Handle(new MyTipsQuery(), default)).Single();
        Assert.Equal((1600m, 3, 16m, 8m, 0.5m, 400m), (mine.PoolAmount, mine.PeopleCount, mine.TotalWeight, mine.Hours, mine.Points, mine.Amount));
        Assert.Empty(await H(_manager).Handle(new MyTipsQuery(), default));
        var notes = await _db.Notifications.ToListAsync();
        Assert.Equal(3, notes.Count);
        Assert.All(notes, n => Assert.DoesNotContain("400", n.Message));   // tutar kilit ekranına düşmez
    }

    [Fact]
    public async Task Cikisi_Eksik_Olan_Ve_Cakisan_Donem_Soylenir()
    {
        await SetupAsync();
        await Clock(_ayse, 8);
        await Clock(_can, 0, open: true);
        Assert.Equal(["Can"], (await Preview()).OpenClocks);
        await Share(100, await Inputs());
        Assert.Equal(100m, (await Preview()).Overlaps.Single().Amount);
        await Assert.ThrowsAsync<InvalidOperationException>(async () => await Share(100, await Inputs()));   // çift dokunma
        await Share(150, await Inputs());   // aynı güne ikinci havuz serbest
    }

    [Fact]
    public async Task Elle_Duzeltme_Isaretlenir_Yonetici_Kendini_Duzeltemez()
    {
        await SetupAsync();
        await Clock(_ayse, 8);
        await Clock(_can, 8);
        await Clock(_manager, 8);
        List<TipInput> Change(List<TipInput> all, Guid who, decimal hours) => all.Select(p => p.UserId == who ? p with { Hours = hours } : p).ToList();
        var inputs = await Inputs();
        await Assert.ThrowsAsync<ForbiddenAccessException>(() => Share(300, Change(inputs, _manager, 9)));
        var pool = await Pool(await Share(300, Change(Change(inputs, _can, 0), _komi, 8)));
        Assert.Equal([("Ayşe", 120m, false), ("Can", 0m, true), ("Deniz", 60m, true), ("Müdür", 120m, false)], pool.Shares.Select(s => (s.Name, s.Amount, s.IsAdjusted)));
        Assert.True((await H(_can).Handle(new MyTipsQuery(), default)).Single().IsAdjusted);
        await Share(500, Change(inputs, _manager, 9), by: _owner);
    }

    [Fact]
    public async Task Eksik_Ya_Da_Yabanci_Kisiyle_Dagitilmaz()
    {
        await SetupAsync();
        await Clock(_ayse, 8);
        await Clock(_can, 8);
        var inputs = await Inputs();
        await Assert.ThrowsAsync<InvalidOperationException>(() => Share(100, inputs.Where(p => p.UserId != _can).ToList()));
        await Assert.ThrowsAsync<InvalidOperationException>(() => Share(100, [.. inputs, new TipInput(_owner, 8, 1)]));
        await Assert.ThrowsAsync<InvalidOperationException>(() => Share(100, inputs.Select(p => p with { Points = p.UserId == _manager ? p.Points : 0 }).ToList()));
    }

    [Fact]
    public async Task Odenen_Dagitim_Silinmez_Silinenin_Bildirimi_Kalkar()
    {
        await SetupAsync();
        await Clock(_ayse, 8);
        var (keep, drop) = (await Share(100, await Inputs()), await Share(200, await Inputs()));
        await H(_manager).Handle(new MarkTipsPaidCommand(keep, true), default);
        await Assert.ThrowsAsync<InvalidOperationException>(() => H(_owner).Handle(new DeleteTipsCommand(keep), default));
        await H(_manager).Handle(new DeleteTipsCommand(drop), default);
        Assert.Equal(keep, (await _db.Notifications.SingleAsync()).RelatedEntityId);
        Assert.Single(_db.TipShares);
        Assert.NotNull((await H(_ayse).Handle(new MyTipsQuery(), default)).Single().PaidAt);
    }

    [Fact]
    public async Task Yetkiler()
    {
        await SetupAsync();
        await Clock(_ayse, 8);
        var id = await Share(100, await Inputs());
        Task Allow(Guid u, object r) => new AccessPolicy(_db, new FakeCurrentUserProvider { CurrentUserId = u }).CheckAsync(r, default);
        Task Denied(Guid u, object r) => Assert.ThrowsAsync<ForbiddenAccessException>(() => Allow(u, r));
        await Denied(_ayse, new TipBoardQuery(_branch));
        await Denied(_ayse, new TipPreviewQuery(_branch, _day, _day));
        await Denied(_manager, new TipBoardQuery(_other));
        await Denied(_manager, new DistributeTipsCommand(_other, _day, _day, 1, []));
        await Denied(_manager, new SetTipPointsCommand(_bar, 2));
        await Allow(_manager, new MarkTipsPaidCommand(id, true));
        await Denied(_manager, new MarkTipsPaidCommand(id, false));
        await Allow(_owner, new MarkTipsPaidCommand(id, false));
        await H(_owner).Handle(new SetTipPointsCommand(_komiPos, 0), default);
        Assert.Equal(0m, (await Preview()).People.Single(p => p.UserId == _komi).Points);
    }

    [Fact]
    public void Gecersiz_Tutar_Ve_Tarih()
    {
        bool Ok(decimal amount, int from, int to, decimal hours = 1, decimal points = 1)
        {
            var today = DateOnly.FromDateTime(BusinessTime.Now());
            return new DistributeTipsValidator().Validate(new DistributeTipsCommand(_branch, today.AddDays(from), today.AddDays(to), amount, [new TipInput(_branch, hours, points)])).IsValid;
        }
        Assert.True(Ok(10.25m, -6, 0));
        Assert.False(Ok(0, -6, 0));
        Assert.False(Ok(10.255m, -6, 0));
        Assert.False(Ok(10, -6, 1));
        Assert.False(Ok(10, 0, -1));
        Assert.False(Ok(10, -62, 0));
        Assert.False(Ok(10, -6, 0, hours: -1));
        Assert.False(Ok(10, -6, 0, points: 11));
    }
}
