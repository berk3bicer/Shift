using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using Shift.Application.Common;
using Shift.Application.Common.Behaviors;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;
using Shift.Application.Features.Admin;
using Shift.Application.Features.Subscription;
using Shift.Domain.Entities;
using Shift.Infrastructure.Background;
using Shift.Infrastructure.Persistence;

namespace Shift.Tests;

// Sitedeki "Fiyat iste" formu → yönetim ekranındaki İstekler.
public class PriceRequestTests
{
    private readonly ShiftDbContext _db = new(
        new DbContextOptionsBuilder<ShiftDbContext>().UseInMemoryDatabase(Guid.NewGuid().ToString()).Options,
        new FakeTenantProvider());

    private static readonly AskPriceCommand Ask = new(
        " Ayşe Yılmaz ", "Köşe\r\nBcc: x kotu.com", " Ayse@Ornek.test ", "0532 123 45 67", 40, 2,
        (int)BusinessType.Hospitality, (int)(PriceNeed.Schedule | PriceNeed.Pay), "  Gece vardiyamız var.  ");

    private Task Send(AskPriceCommand ask, IEmailSender mail, string? to = "biz@ornek.test")
        => new AskPriceHandler(_db, mail, new AppUrlOptions("http://x"), new BillingInfo(null, null, to, null), NullLogger<AskPriceHandler>.Instance)
            .Handle(ask, default);

    [Fact]
    public async Task Istek_Yonetime_Duser_Haber_Kisisel_Bilgi_Tasimaz()
    {
        Assert.True(new AskPriceValidator().Validate(Ask).IsValid);
        Assert.False(SubscriptionGate.Closes(Ask)); // oturumsuz: abonelik kapısına takılmaz
        var mail = new FakeEmailSender();
        await Send(Ask, mail);

        var r = Assert.Single(await new TenantAdminService(_db).PriceRequestsAsync(default));
        Assert.Equal(("Ayşe Yılmaz", "ayse@ornek.test", "0532 123 45 67", 40, 2, "Gece vardiyamız var."), (r.Name, r.Email, r.Phone, r.People, r.Branches, r.Message));
        Assert.Equal((BusinessType.Hospitality, PriceNeed.Schedule | PriceNeed.Pay), (r.Type, r.Needs));

        var sent = Assert.Single(mail.Sent);
        Assert.Equal("Fiyat isteği: Köşe Bcc: x kotu. com", sent.Subject);
        Assert.Contains("40 ve üzeri kişi, 2 şube", sent.TextBody);
        Assert.Contains("http://x/yonetim/istekler", sent.TextBody);
        foreach (var secret in new[] { "ayse@", "532", "Yılmaz", "Gece" }) Assert.DoesNotContain(secret, sent.TextBody + sent.HtmlBody);
    }

    [Fact]
    public async Task Haber_Gidemese_De_Istek_Kaybolmaz()
    {
        await Send(Ask, new BrokenSender());
        await Send(Ask, new BrokenSender(), to: null);
        Assert.Equal(2, await _db.PriceRequests.CountAsync());
    }

    private class BrokenSender : IEmailSender
    {
        public Task SendAsync(string to, string subject, EmailContent content, CancellationToken ct = default) => throw new InvalidOperationException("smtp");
    }

    [Fact]
    public void Hatali_Bilgi_Kabul_Edilmez_Telefon_Istege_Bagli()
    {
        bool Ok(AskPriceCommand a) => new AskPriceValidator().Validate(a).IsValid;
        Assert.True(Ok(Ask with { Phone = null, Message = null, Needs = 0 }));
        Assert.True(Ok(Ask with { Phone = "" }));
        foreach (var bad in new[]
        {
            Ask with { Email = "" }, Ask with { Email = "ayse@" }, Ask with { Email = "0532 123 45 67" }, Ask with { Phone = "123" },
            Ask with { Name = " " }, Ask with { Business = "" }, Ask with { People = 0 }, Ask with { People = 41 }, Ask with { Branches = 0 },
            Ask with { Type = 99 }, Ask with { Needs = 64 }, Ask with { Needs = -1 }, Ask with { Message = new string('a', 1001) },
        }) Assert.False(Ok(bad), bad.ToString());
    }

    [Fact]
    public async Task Ulasilan_Alta_Iner_Geri_Alinir_Ve_Silinir()
    {
        var old = new PriceRequest { Name = "Eski", CreatedAt = DateTime.UtcNow.AddDays(-2) };
        var fresh = new PriceRequest { Name = "Yeni" };
        _db.PriceRequests.AddRange(old, fresh);
        await _db.SaveChangesAsync();
        var admin = new TenantAdminService(_db);
        async Task<string> Names() => string.Join(",", (await admin.PriceRequestsAsync(default)).Select(r => r.Name));

        Assert.Equal("Yeni,Eski", await Names());
        await admin.SetPriceRequestHandledAsync(fresh.Id, true, default);
        Assert.Equal("Eski,Yeni", await Names());
        await admin.SetPriceRequestHandledAsync(fresh.Id, false, default);
        Assert.Equal("Yeni,Eski", await Names());
        await admin.DeletePriceRequestAsync(old.Id, default);
        Assert.Equal("Yeni", await Names());
        await Assert.ThrowsAsync<KeyNotFoundException>(() => admin.DeletePriceRequestAsync(old.Id, default));
    }

    [Fact]
    public async Task Alti_Ayi_Dolan_Kendiliginden_Silinir()
    {
        _db.PriceRequests.AddRange(
            new PriceRequest { Name = "Dolan", CreatedAt = DateTime.UtcNow.AddDays(-181) },
            new PriceRequest { Name = "Duran", CreatedAt = DateTime.UtcNow.AddDays(-179) });
        await _db.SaveChangesAsync();
        Assert.Equal(1, await new PriceRequestCleanup(_db).RunAsync(DateTime.UtcNow, default));
        Assert.Equal("Duran", (await _db.PriceRequests.SingleAsync()).Name);
        Assert.Equal(DeletionKind.PriceRequest, (await _db.DeletionRecords.SingleAsync()).Kind);
    }
}
