using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Behaviors;
using Shift.Application.Common.Services;
using Shift.Application.Features.Subscription;
using Shift.Domain.Entities;
using Shift.Infrastructure.Persistence;

namespace Shift.Tests;

// Kart kodu: her kod bir kez, işletme başına bir kod, ekstra gün.
public class CardCodeTests
{
    private readonly string _store = Guid.NewGuid().ToString(); // işletmeler aynı veritabanını paylaşır

    private ShiftDbContext NewDb(Guid tenant) => new(
        new DbContextOptionsBuilder<ShiftDbContext>().UseInMemoryDatabase(_store).Options,
        new FakeTenantProvider { CurrentTenantId = tenant });

    private async Task<Tenant> Add(double trial = 10, double? paid = null, bool active = true)
    {
        var t = new Tenant
        {
            Name = "Kafe", IsActive = active, TrialEndsAt = DateTime.UtcNow.AddDays(trial),
            PaidUntil = paid is { } p ? DateTime.UtcNow.AddDays(p) : null
        };
        var db = NewDb(t.Id);
        db.Tenants.Add(t);
        await db.SaveChangesAsync();
        return t;
    }

    private async Task Seed(string code = "TST347", int days = 30)
    {
        var db = NewDb(Guid.NewGuid());
        db.CardCodes.Add(new CardCode { Code = code, Days = days });
        await db.SaveChangesAsync();
    }

    private Task<RedeemCodeResult> Redeem(Tenant t, string code)
        => new RedeemCodeHandler(NewDb(t.Id), new FakeTenantProvider { CurrentTenantId = t.Id })
            .Handle(new RedeemCodeCommand(code), default);

    private Task<Tenant> Reload(Tenant t) => NewDb(t.Id).Tenants.AsNoTracking().SingleAsync(x => x.Id == t.Id);
    private Task<List<SubscriptionEvent>> Events(Tenant t) => NewDb(t.Id).SubscriptionEvents.ToListAsync();
    private Task<CardCode> Stored(string code) => NewDb(Guid.NewGuid()).CardCodes.AsNoTracking().SingleAsync(c => c.Code == code);

    private async Task Rejected(Tenant t, string message, string code = "TST-347")
    {
        var before = await Reload(t);
        var count = (await Events(t)).Count;
        var ex = await Assert.ThrowsAsync<InvalidOperationException>(() => Redeem(t, code));
        Assert.Contains(message, ex.Message);
        var after = await Reload(t);
        Assert.Equal((before.TrialEndsAt, before.PaidUntil, count), (after.TrialEndsAt, after.PaidUntil, (await Events(t)).Count));
    }

    [Fact]
    public async Task Dogru_Kod_Denemenin_Bitisine_30_Gun_Ekler()
    {
        await Seed();
        var t = await Add(trial: 10);
        var result = await Redeem(t, "TST-347");

        Assert.Equal((30, SubscriptionState.Trial, 40), (result.Days, result.Status.State, result.Status.DaysLeft));
        Assert.Equal(t.TrialEndsAt.AddDays(30), (await Reload(t)).TrialEndsAt);
        var e = Assert.Single(await Events(t));
        Assert.Equal((SubscriptionEventType.CodeUsed, 30, "Kart kodu", (string?)null), (e.Type, e.Days, e.By, e.Note));
        var code = await Stored("TST347");
        Assert.Equal((true, t.Id), (code.UsedAt is not null, code.UsedByTenantId));
    }

    [Fact]
    public async Task Gun_Sayisi_Kodun_Kendisinden_Gelir()
    {
        await Seed(days: 7);
        var t = await Add(trial: 10);
        Assert.Equal(7, (await Redeem(t, "TST-347")).Days);
        Assert.Equal(t.TrialEndsAt.AddDays(7), (await Reload(t)).TrialEndsAt);
    }

    [Theory]
    [InlineData("tst-347")] [InlineData("TST347")] [InlineData(" tst 347 ")]
    public async Task Yazim_Farki_Onemli_Degil(string code)
    {
        await Seed();
        Assert.Equal(30, (await Redeem(await Add(), code)).Days);
    }

    [Theory]
    [InlineData("TST-348")] [InlineData("---")]
    public async Task Yanlis_Ya_Da_Bos_Kod_Bir_Sey_Degistirmez(string code)
    {
        await Seed();
        await Rejected(await Add(), "geçerli değil", code);
        Assert.Null((await Stored("TST347")).UsedAt);
    }

    [Fact]
    public async Task Kod_Tek_Kez_Gecer_Ikinci_Isletme_Gun_Alamaz()
    {
        await Seed();
        var first = await Add();
        await Redeem(first, "TST-347");
        await Rejected(first, "daha önce kullanılmış");
        await Rejected(await Add(), "daha önce kullanılmış");
        Assert.Equal(first.Id, (await Stored("TST347")).UsedByTenantId);
    }

    [Fact]
    public async Task Isletme_Ikinci_Kod_Kullanamaz_Kod_Harcanmaz()
    {
        await Seed();
        await Seed("TST348");
        var t = await Add();
        await Redeem(t, "TST-347");
        await Rejected(t, "daha önce bir kart kodu", "TST-348");
        Assert.Null((await Stored("TST348")).UsedAt);
    }

    [Fact]
    public async Task Suresi_Biten_Isletme_Bugunden_Baslar()
    {
        await Seed();
        var result = await Redeem(await Add(trial: -12), "TST-347");
        Assert.Equal((true, 30), (result.Status.CanWrite, result.Status.DaysLeft));
    }

    [Fact]
    public async Task Odeyen_Isletmede_Odenmis_Donem_Uzar()
    {
        await Seed();
        var t = await Add(trial: -40, paid: 5);
        await Redeem(t, "TST-347");
        Assert.Equal(t.PaidUntil!.Value.AddDays(30), (await Reload(t)).PaidUntil);
    }

    [Fact]
    public async Task Askidaki_Isletme_Kullanamaz_Kod_Harcanmaz()
    {
        await Seed();
        await Rejected(await Add(active: false), "askıda");
        Assert.Null((await Stored("TST347")).UsedAt);
    }

    [Fact]
    public void Salt_Okunurken_De_Acik() => Assert.False(SubscriptionGate.Closes(new RedeemCodeCommand("x")));
}
