using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using Shift.Application.Common;
using Shift.Application.Common.Services;
using Shift.Application.Features.Auth.AcceptInvite;
using Shift.Application.Features.Auth.Register;
using Shift.Application.Features.Staff.Create;
using Shift.Domain.Entities;
using Shift.Infrastructure.Persistence;

namespace Shift.Tests;

// KVKK onayının kanıtı: onaysız hesap açılmaz, onay kim/ne zaman/hangi sürüm/nereden diye saklanır.
public class ConsentRecordTests
{
    private static ShiftDbContext NewDb(Guid? tenant) => new(
        new DbContextOptionsBuilder<ShiftDbContext>().UseInMemoryDatabase(Guid.NewGuid().ToString()).Options,
        new FakeTenantProvider { CurrentTenantId = tenant });

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("2020-01-01")] // açık kalmış eski sayfa
    public void Onaysiz_Ya_Da_Eski_Surumle_Hesap_Acilmaz(string? version)
    {
        Assert.Contains(new RegisterValidator().Validate(new RegisterCommand("K", 0, "S", "s@x.com", "uzun-sifre", version)).Errors, e => e.ErrorMessage == KvkkText.Error);
        Assert.Contains(new AcceptInviteValidator().Validate(new AcceptInviteCommand("t", "YeniSifre1", version)).Errors, e => e.ErrorMessage == KvkkText.Error);
        Assert.True(new AcceptInviteValidator().Validate(new AcceptInviteCommand("t", "YeniSifre1", KvkkText.Version)).IsValid);
    }

    [Fact]
    public void Kosullar_Ayrica_Kabul_Edilmeden_Isletme_Acilmaz()
    {
        var read = new RegisterCommand("K", 0, "S", "s@x.com", "uzun-sifre", KvkkText.Version);
        Assert.Equal(KvkkText.TermsError, Assert.Single(new RegisterValidator().Validate(read).Errors).ErrorMessage);
        Assert.True(new RegisterValidator().Validate(read with { TermsAccepted = true }).IsValid);
    }

    [Fact]
    public void Ip_Istek_Govdesinden_Okunmaz()
    {
        var web = new JsonSerializerOptions(JsonSerializerDefaults.Web);
        Assert.Null(JsonSerializer.Deserialize<RegisterCommand>("""{"email":"a@b.co","clientIp":"1.2.3.4"}""", web)!.ClientIp);
        Assert.Null(JsonSerializer.Deserialize<AcceptInviteCommand>("""{"token":"t","clientIp":"1.2.3.4"}""", web)!.ClientIp);
    }

    [Fact]
    public async Task Sahibin_Onayi_Kayitla_Birlikte_Yazilir()
    {
        var db = NewDb(null);
        var r = await new RegisterHandler(db, new EmailVerificationService(db, new FakeEmailSender(), new AppUrlOptions("http://x")), SubscriptionTests.Notice(new FakeEmailSender()), NullLogger<RegisterHandler>.Instance)
            .Handle(new RegisterCommand("Kafe", 0, "Sahip", "s@x.com", "uzun-sifre", KvkkText.Version) { ClientIp = "10.0.0.7" }, default);
        var c = await db.ConsentRecords.IgnoreQueryFilters().SingleAsync();
        Assert.Equal((r.TenantId, r.UserId, KvkkText.Version, ConsentSource.Register, "10.0.0.7"), (c.TenantId, c.UserId, c.TextVersion, c.Source, c.IpAddress));
        Assert.True(DateTime.UtcNow - c.CreatedAt < TimeSpan.FromMinutes(1));
        // Yeni işletme iki mola türüyle başlar.
        Assert.Equal([("Yemek molası", 60, BreakDeduction.All), ("Kısa mola", 15, BreakDeduction.None)],
            (await db.BreakTypes.IgnoreQueryFilters().Where(t => t.TenantId == r.TenantId && t.IsActive).OrderBy(t => t.SortOrder).ToListAsync())
            .Select(t => (t.Name, t.Minutes, t.Deduction)));
    }

    [Fact]
    public async Task Personelin_Onayi_Davet_Kabulunde_Yazilir_Gecersiz_Baglantida_Yazilmaz()
    {
        var tenant = Guid.NewGuid();
        var db = NewDb(tenant);
        var branch = new Branch { Name = "Merkez" };
        db.AddRange(branch, new Role { Type = RoleType.Staff, Name = "Personel" });
        await db.SaveChangesAsync();
        var mail = new FakeEmailSender();
        var user = (await new CreateStaffHandler(db, new InvitationService(db, mail, new AppUrlOptions("http://x")))
            .Handle(new CreateStaffCommand("Ali", "ali@kafe.com", RoleType.Staff, [branch.Id], null), default)).UserId;
        Assert.Empty(await db.ConsentRecords.ToListAsync()); // davet edilmek onay değildir

        var accept = new AcceptInviteHandler(db);
        await Assert.ThrowsAsync<InvalidOperationException>(() => accept.Handle(new AcceptInviteCommand("yok", "YeniSifre1", KvkkText.Version), default));
        Assert.Empty(await db.ConsentRecords.ToListAsync());

        var raw = CreateStaffTests.ExtractToken(mail.Sent.Single().HtmlBody, "davet");
        await accept.Handle(new AcceptInviteCommand(raw, "YeniSifre1", KvkkText.Version) { ClientIp = "10.0.0.8" }, default);
        var c = await db.ConsentRecords.SingleAsync();
        Assert.Equal((tenant, user, ConsentSource.Invite, "10.0.0.8"), (c.TenantId, c.UserId, c.Source, c.IpAddress));
    }
}
