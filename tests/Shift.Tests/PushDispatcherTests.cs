using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Shift.Application.Common.Interfaces;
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
        return (new PushDispatcher(sp.GetRequiredService<IServiceScopeFactory>(), new VapidKeys(cfg)), sp, tenant, Guid.NewGuid());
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
            await db.SaveChangesAsync();
        }

        var sent = new List<(string Endpoint, string Payload)>();
        d.Sender = (sub, payload, _, _) =>
        {
            if (sub.Endpoint.EndsWith("gone"))
                throw new WebPushException("gone", sub, new HttpResponseMessage(System.Net.HttpStatusCode.Gone));
            sent.Add((sub.Endpoint, payload));
            return Task.CompletedTask;
        };

        await d.DispatchAsync(new PushJob(user, NotificationType.ShiftReminder, "Vardiyan 09:00'da başlıyor."), CancellationToken.None);

        Assert.Single(sent);
        using var doc = System.Text.Json.JsonDocument.Parse(sent[0].Payload);
        Assert.Equal("Vardiyan yaklaşıyor", doc.RootElement.GetProperty("title").GetString());
        Assert.Equal("Vardiyan 09:00'da başlıyor.", doc.RootElement.GetProperty("body").GetString());
        Assert.Equal("/bildirim/21", doc.RootElement.GetProperty("url").GetString());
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
        await d.DispatchAsync(new PushJob(user, NotificationType.TaskAssigned, "x"), CancellationToken.None);
        using var check = sp.CreateScope();
        Assert.Single(await check.ServiceProvider.GetRequiredService<ShiftDbContext>().PushSubscriptions.IgnoreQueryFilters().ToListAsync());
    }
}
