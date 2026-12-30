using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Shift.Application.Common;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;
using Shift.Application.Features.Push;
using Shift.Domain.Entities;
using Shift.Infrastructure.Persistence;
using Shift.Infrastructure.Push;
using WebPush;

namespace Shift.Tests;

public class PushDispatcherTests
{
    private static (PushDispatcher d, ServiceProvider sp, Guid tenant, Guid user) Build()
    {
        var k = VapidHelper.GenerateVapidKeys();
        var cfg = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
        { ["Push:PublicKey"] = k.PublicKey, ["Push:PrivateKey"] = k.PrivateKey }).Build();
        var tenant = Guid.NewGuid();
        var dbName = Guid.NewGuid().ToString();
        var services = new ServiceCollection();
        services.AddSingleton<ITenantProvider>(new FakeTenantProvider { CurrentTenantId = tenant });
        services.AddDbContext<ShiftDbContext>(o => o.UseInMemoryDatabase(dbName));
        var sp = services.BuildServiceProvider();
        return (new PushDispatcher(sp.GetRequiredService<IServiceScopeFactory>(), new VapidKeys(cfg), new AppUrlOptions("https://panel.example/")), sp, tenant, Guid.NewGuid());
    }

    [Fact]
    public async Task Abonelikli_Cihaza_Yuk_Gider_Suresi_Dolan_Abonelik_Silinir()
    {
        var (d, sp, tenant, user) = Build();
        using (var scope = sp.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<ShiftDbContext>();
            db.PushSubscriptions.Add(new Shift.Domain.Entities.PushSubscription { TenantId = tenant, UserId = user, Endpoint = "https://push.example/ok", P256dh = "p", Auth = "a" });
            db.PushSubscriptions.Add(new Shift.Domain.Entities.PushSubscription { TenantId = tenant, UserId = user, Endpoint = "https://push.example/gone", P256dh = "p", Auth = "a" });
            foreach (var (who, read) in new[] { (user, false), (user, false), (user, true), (Guid.NewGuid(), false) })
                db.Notifications.Add(new Notification { TenantId = tenant, UserId = who, IsRead = read, Type = NotificationType.TaskAssigned, Message = "x" });
            await db.SaveChangesAsync();
        }

        var sent = new List<(string Endpoint, string Payload, Dictionary<string, object> Options)>();
        d.Sender = (sub, payload, options, _) =>
        {
            if (sub.Endpoint.EndsWith("gone"))
                throw new WebPushException("gone", sub, new HttpResponseMessage(System.Net.HttpStatusCode.Gone));
            sent.Add((sub.Endpoint, payload, options));
            return Task.CompletedTask;
        };

        var id = Guid.NewGuid();
        await d.DispatchAsync(new PushJob(user, NotificationType.ShiftReminder, "09:00–17:00 arası çalışıyorsun.", id), CancellationToken.None);

        Assert.Single(sent);
        using var doc = System.Text.Json.JsonDocument.Parse(sent[0].Payload);
        var root = doc.RootElement;
        var shown = root.GetProperty("notification");
        Assert.Equal("Vardiyan yaklaşıyor", shown.GetProperty("title").GetString());
        Assert.Equal("09:00–17:00 arası çalışıyorsun.", shown.GetProperty("body").GetString());
        Assert.Equal($"/bildirim/21?b={id}", root.GetProperty("path").GetString());
        Assert.Equal(id, root.GetProperty("id").GetGuid());
        // Simgedeki sayı: yalnız kişinin kendi okunmamışları. iPhone metin olarak okur.
        Assert.Equal(2, root.GetProperty("unread").GetInt32());
        Assert.Equal("2", shown.GetProperty("app_badge").GetString());
        // iPhone'un kendi biçimi: sayı sabittir, adres tam olmalıdır.
        Assert.Equal(8030, root.GetProperty("web_push").GetInt32());
        Assert.Equal($"https://panel.example/bildirim/21?b={id}", shown.GetProperty("navigate").GetString());
        // Vardiya hatırlatması telefon saatler sonra açılınca gelmesin.
        Assert.Equal(2 * 60 * 60, sent[0].Options["TTL"]);
        Assert.Equal("high", ((Dictionary<string, object>)sent[0].Options["headers"])["Urgency"]);
        using var check = sp.CreateScope();
        var left = await check.ServiceProvider.GetRequiredService<ShiftDbContext>().PushSubscriptions.IgnoreQueryFilters().ToListAsync();
        Assert.Single(left);
        Assert.EndsWith("ok", left[0].Endpoint);
    }

    [Fact]
    public async Task Gecici_Hata_Push_Akisini_Bozmaz()
    {
        var (d, sp, tenant, user) = Build();
        using (var scope = sp.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<ShiftDbContext>();
            db.PushSubscriptions.Add(new Shift.Domain.Entities.PushSubscription { TenantId = tenant, UserId = user, Endpoint = "https://push.example/x", P256dh = "p", Auth = "a" });
            await db.SaveChangesAsync();
        }
        d.Sender = (_, _, _, _) => throw new HttpRequestException("ağ yok");
        await d.DispatchAsync(new PushJob(user, NotificationType.TaskAssigned, "x", Guid.NewGuid()), CancellationToken.None);
        using var check = sp.CreateScope();
        Assert.Single(await check.ServiceProvider.GetRequiredService<ShiftDbContext>().PushSubscriptions.IgnoreQueryFilters().ToListAsync());
    }

    // Cihaz, sunucunun ölü sayıp sildiği adresi buradan anlar ve yenisini alır.
    [Fact]
    public async Task Abonelik_Kaydi_Adresin_Yeni_Olup_Olmadigini_Soyler()
    {
        var (_, sp, tenant, user) = Build();
        using var scope = sp.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ShiftDbContext>();
        var handler = new PushHandlers(db, new FakeCurrentUserProvider { CurrentUserId = user }, new FakeTenantProvider { CurrentTenantId = tenant });
        var save = new SubscribePushCommand("https://push.example/1", "p", "a", null, KvkkText.Version);

        Assert.True(await handler.Handle(save, default));
        Assert.False(await handler.Handle(save, default));
        db.PushSubscriptions.RemoveRange(await db.PushSubscriptions.ToListAsync());
        await db.SaveChangesAsync();
        Assert.True(await handler.Handle(save, default));
    }

    // Telefon bildirimi ayrı açık rızadır: metnin sürümü ve geri çekme tarihi kayda geçer.
    [Fact]
    public async Task Bildirim_Rizasi_Ve_Geri_Cekilmesi_Kayda_Gecer()
    {
        var (_, sp, tenant, user) = Build();
        using var scope = sp.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ShiftDbContext>();
        var handler = new PushHandlers(db, new FakeCurrentUserProvider { CurrentUserId = user }, new FakeTenantProvider { CurrentTenantId = tenant });

        await handler.Handle(new SubscribePushCommand("https://push.example/1", "p", "a", null, KvkkText.Version, "1.2.3.4"), default);
        var given = await db.ConsentRecords.IgnoreQueryFilters().SingleAsync();
        Assert.Equal(ConsentSource.Push, given.Source);
        Assert.Equal(KvkkText.Version, given.TextVersion);

        await handler.Handle(new UnsubscribePushCommand("https://push.example/1", true, "1.2.3.4"), default);
        Assert.Equal(1, await db.ConsentRecords.IgnoreQueryFilters().CountAsync(c => c.Source == ConsentSource.PushWithdrawn));

        // Eski sürümle verilen rıza geçersizdir.
        Assert.False(new SubscribePushValidator().Validate(new SubscribePushCommand("https://push.example/2", "p", "a", null, "2020-01-01")).IsValid);
    }

    // Rızası olmayan kişinin cihazına yeni adres eklenmez; rızası kayıtlıysa cihaz yenilemesi (syncPush, sürümsüz) sürer.
    [Fact]
    public async Task Yeni_Cihaz_Adresi_Rizasiz_Eklenmez_Rizali_Kisinin_Yenilemesi_Surer()
    {
        var (_, sp, tenant, user) = Build();
        using var scope = sp.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ShiftDbContext>();
        var handler = new PushHandlers(db, new FakeCurrentUserProvider { CurrentUserId = user }, new FakeTenantProvider { CurrentTenantId = tenant });
        var renew = new SubscribePushCommand("https://push.example/new", "p", "a", null);

        await Assert.ThrowsAsync<InvalidOperationException>(() => handler.Handle(renew, default));

        db.ConsentRecords.Add(new ConsentRecord { TenantId = tenant, UserId = user, TextVersion = KvkkText.Version, Source = ConsentSource.Push, CreatedAt = DateTime.UtcNow.AddMinutes(-10) });
        await db.SaveChangesAsync();
        Assert.True(await handler.Handle(renew, default));

        // Rıza geri çekildiyse sürümsüz yenileme de yeni adres açamaz.
        db.ConsentRecords.Add(new ConsentRecord { TenantId = tenant, UserId = user, TextVersion = KvkkText.Version, Source = ConsentSource.PushWithdrawn, CreatedAt = DateTime.UtcNow.AddMinutes(-5) });
        await db.SaveChangesAsync();
        await Assert.ThrowsAsync<InvalidOperationException>(() => handler.Handle(renew with { Endpoint = "https://push.example/other" }, default));
    }

    [Theory]
    [InlineData("2026-12-24", "2026-12-24", "24 Aralık")]
    [InlineData("2026-12-24", "2026-12-26", "24–26 Aralık")]
    [InlineData("2026-12-28", "2027-01-03", "28 Aralık – 3 Ocak")]
    public void Gun_Araligi_Kisa_Yazilir(string from, string to, string expected)
        => Assert.Equal(expected, DateText.Days(DateOnly.Parse(from), DateOnly.Parse(to)));

    // Bildirim adresini kullanıcı seçer: iç ağa ve sunucunun kendisine bağlanılmaz.
    [Theory]
    [InlineData("8.8.8.8", true)]
    [InlineData("198.20.0.1", true)]
    [InlineData("2a00:1450:4017:80f::200a", true)]
    [InlineData("127.0.0.1", false)]
    [InlineData("10.1.2.3", false)]
    [InlineData("172.20.0.5", false)]
    [InlineData("192.168.1.10", false)]
    [InlineData("169.254.169.254", false)]
    [InlineData("100.64.0.1", false)]
    [InlineData("198.18.0.1", false)]
    [InlineData("::1", false)]
    [InlineData("fd00::1", false)]
    [InlineData("fe80::1", false)]
    [InlineData("::ffff:10.0.0.1", false)]
    [InlineData("64:ff9b::a00:1", false)]
    public void Bildirim_Yalniz_Internetteki_Adrese_Gider(string ip, bool expected)
        => Assert.Equal(expected, PublicHttp.IsPublic(System.Net.IPAddress.Parse(ip)));

    // ── Rıza ve cihaz sahipliği ──

    private static Shift.Domain.Entities.PushSubscription Sub(Guid tenant, Guid user, string endpoint)
        => new() { TenantId = tenant, UserId = user, Endpoint = endpoint, P256dh = "p", Auth = "a" };

    private static PushHandlers HandlersFor(ShiftDbContext db, Guid user, Guid tenant)
        => new(db, new FakeCurrentUserProvider { CurrentUserId = user }, new FakeTenantProvider { CurrentTenantId = tenant });

    private static void Add(IServiceProvider sp, params Shift.Domain.Entities.PushSubscription[] subs)
    {
        using var scope = sp.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ShiftDbContext>();
        db.PushSubscriptions.AddRange(subs);
        db.SaveChanges();
    }

    // Rıza geri çekilince kişinin BÜTÜN cihazları kapanır; başkasının cihazı durur.
    [Fact]
    public async Task Rizanin_Geri_Cekilmesi_Butun_Cihazlari_Kapatir()
    {
        var (_, sp, tenant, user) = Build();
        var other = Guid.NewGuid();
        Add(sp, Sub(tenant, user, "https://push.example/a"), Sub(tenant, user, "https://push.example/b"), Sub(tenant, other, "https://push.example/c"));

        using var scope = sp.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ShiftDbContext>();
        await HandlersFor(db, user, tenant).Handle(new UnsubscribePushCommand("https://push.example/a", true), default);

        Assert.Equal(0, await db.PushSubscriptions.IgnoreQueryFilters().CountAsync(p => p.UserId == user));
        Assert.Equal(1, await db.PushSubscriptions.IgnoreQueryFilters().CountAsync(p => p.UserId == other));
        Assert.Equal(1, await db.ConsentRecords.IgnoreQueryFilters().CountAsync(c => c.UserId == user && c.Source == ConsentSource.PushWithdrawn));
    }

    // Yalnız bu cihaz kapanır; rıza sürer ve geri çekme kaydı yazılmaz.
    [Fact]
    public async Task Tek_Cihaz_Kapanir_Riza_Surer()
    {
        var (_, sp, tenant, user) = Build();
        var other = Guid.NewGuid();
        Add(sp, Sub(tenant, user, "https://push.example/a"), Sub(tenant, user, "https://push.example/b"), Sub(tenant, other, "https://push.example/c"));

        using var scope = sp.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ShiftDbContext>();
        await HandlersFor(db, user, tenant).Handle(new UnsubscribePushCommand("https://push.example/a", false), default);

        Assert.Equal("https://push.example/b", (await db.PushSubscriptions.IgnoreQueryFilters().SingleAsync(p => p.UserId == user)).Endpoint);
        Assert.Equal(1, await db.PushSubscriptions.IgnoreQueryFilters().CountAsync(p => p.UserId == other));
        Assert.Equal(0, await db.ConsentRecords.IgnoreQueryFilters().CountAsync());
    }

    // Rızasını geri alan kişinin elle eklenmiş cihazı yenilenmez ve ona hiçbir bildirim gitmez.
    [Fact]
    public async Task Rizasi_Geri_Alinmis_Kisi_Yenileyemez_Gonderim_Yapilmaz()
    {
        var (d, sp, tenant, user) = Build();
        Add(sp, Sub(tenant, user, "https://push.example/left"));
        using (var scope = sp.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<ShiftDbContext>();
            await HandlersFor(db, user, tenant).Handle(new UnsubscribePushCommand("https://push.example/left", true), default);
        }
        Add(sp, Sub(tenant, user, "https://push.example/left"));   // geri çekildikten sonra kalan adres

        using (var scope = sp.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<ShiftDbContext>();
            var renew = new SubscribePushCommand("https://push.example/left", "p", "a", null);
            await Assert.ThrowsAsync<InvalidOperationException>(() => HandlersFor(db, user, tenant).Handle(renew, default));
            Assert.Equal(0, await db.PushSubscriptions.IgnoreQueryFilters().CountAsync(p => p.Endpoint == "https://push.example/left"));
        }

        Add(sp, Sub(tenant, user, "https://push.example/left"));
        var sent = 0;
        d.Sender = (_, _, _, _) => { sent++; return Task.CompletedTask; };
        await d.DispatchAsync(new PushJob(user, NotificationType.TaskAssigned, "x", Guid.NewGuid()), CancellationToken.None);
        Assert.Equal(0, sent);
        using var check = sp.CreateScope();
        Assert.Equal(0, await check.ServiceProvider.GetRequiredService<ShiftDbContext>().PushSubscriptions.IgnoreQueryFilters().CountAsync(p => p.UserId == user));
    }

    // Adres A'ya kayıtlıyken rızasız B yenilerse A'nın aboneliği silinir; rızalı B yenilerse adres B'ye geçer.
    [Fact]
    public async Task Baskasina_Kayitli_Adres_Rizasiz_Yenilenince_Silinir_Rizali_Devralir()
    {
        var (_, sp, tenant, a) = Build();
        var b = Guid.NewGuid();
        const string endpoint = "https://push.example/dev";
        Add(sp, Sub(tenant, a, endpoint));

        using (var scope = sp.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<ShiftDbContext>();
            var renew = new SubscribePushCommand(endpoint, "p", "a", null);
            await Assert.ThrowsAsync<InvalidOperationException>(() => HandlersFor(db, b, tenant).Handle(renew, default));
            Assert.Equal(0, await db.PushSubscriptions.IgnoreQueryFilters().CountAsync(p => p.Endpoint == endpoint));
        }

        Add(sp, Sub(tenant, a, endpoint));
        using (var scope = sp.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<ShiftDbContext>();
            db.ConsentRecords.Add(new ConsentRecord { TenantId = tenant, UserId = b, TextVersion = KvkkText.Version, Source = ConsentSource.Push, CreatedAt = DateTime.UtcNow.AddMinutes(-10) });
            await db.SaveChangesAsync();
            Assert.False(await HandlersFor(db, b, tenant).Handle(new SubscribePushCommand(endpoint, "p", "a", null), default));
        }

        using var check = sp.CreateScope();
        var owner = await check.ServiceProvider.GetRequiredService<ShiftDbContext>().PushSubscriptions.IgnoreQueryFilters().SingleAsync(p => p.Endpoint == endpoint);
        Assert.Equal(b, owner.UserId);
    }

    // Hiç rıza kaydı olmayan eski abone kendi adresini yenileyebilir ve bildirim alır.
    [Fact]
    public async Task Rizasiz_Eski_Abone_Kendi_Adresini_Yenileyip_Bildirim_Alir()
    {
        var (d, sp, tenant, user) = Build();
        Add(sp, Sub(tenant, user, "https://push.example/old"));

        using (var scope = sp.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<ShiftDbContext>();
            Assert.False(await HandlersFor(db, user, tenant).Handle(new SubscribePushCommand("https://push.example/old", "p", "a", null), default));
        }

        var sent = 0;
        d.Sender = (_, _, _, _) => { sent++; return Task.CompletedTask; };
        await d.DispatchAsync(new PushJob(user, NotificationType.TaskAssigned, "x", Guid.NewGuid()), CancellationToken.None);
        Assert.Equal(1, sent);
    }
}
