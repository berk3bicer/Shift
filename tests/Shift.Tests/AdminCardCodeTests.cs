using System.Security.Claims;
using MediatR;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging.Abstractions;
using Shift.API.Controllers;
using Shift.Application.Common;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;
using Shift.Application.Features.Admin;
using Shift.Application.Features.Subscription;
using Shift.Domain.Entities;
using Shift.Infrastructure.Persistence;

namespace Shift.Tests;

// Kart kodları yönetim ekranında: liste, "gördüm" ve e-posta haberi.
public class AdminCardCodeTests
{
    private readonly ShiftDbContext _db = new(
        new DbContextOptionsBuilder<ShiftDbContext>().UseInMemoryDatabase(Guid.NewGuid().ToString()).Options,
        new FakeTenantProvider());

    private TenantAdminService Admin => new(_db);

    private async Task<Tenant> Business(string name = "Örnek Kafe")
    {
        var t = new Tenant { Name = name };
        _db.Tenants.Add(t);
        await _db.SaveChangesAsync();
        return t;
    }

    private async Task<CardCode> Code(string text, Guid? usedBy = null, int daysAgo = 0)
    {
        var c = new CardCode { Code = text, UsedByTenantId = usedBy, UsedAt = usedBy is null ? null : DateTime.UtcNow.AddDays(-daysAgo) };
        _db.CardCodes.Add(c);
        await _db.SaveChangesAsync();
        return c;
    }

    private async Task<DateTime?> SeenAt(CardCode c) => (await _db.CardCodes.AsNoTracking().SingleAsync(x => x.Id == c.Id)).SeenAt;

    // Saklama politikası: işletmeye bağlanmayan kodun notu 1 yıl sonra gider, kod durur; her not silmesi kayda geçer.
    [Fact]
    public async Task Eski_Kart_Notu_Silinir_Kaydi_Kalir()
    {
        var t = await Business();
        var (old, fresh, used, cleared) = (await Code("TST361"), await Code("TST362"), await Code("TST363", t.Id), await Code("TST364"));
        foreach (var c in new[] { old, fresh, used, cleared }) await Admin.SetCardCodeNoteAsync(c.Id, "Örnek işletmeye verildi", default);
        Assert.Empty(await _db.DeletionRecords.ToListAsync());
        await Admin.SetCardCodeNoteAsync(cleared.Id, "", default);
        foreach (var c in new[] { old, used }) c.UpdatedAt = DateTime.UtcNow.AddDays(-366);
        await _db.SaveChangesAsync();

        Assert.Equal(1, await new Shift.Infrastructure.Background.CardNoteCleanup(_db).RunAsync(DateTime.UtcNow, default));

        Assert.Null(old.Note);
        Assert.NotNull(fresh.Note);
        Assert.NotNull(used.Note); // işletmenin notu işletmeyle birlikte silinir
        Assert.Equal(4, await _db.CardCodes.CountAsync());
        var log = await _db.DeletionRecords.ToListAsync();
        Assert.All(log, d => Assert.Equal(DeletionKind.CardNote, d.Kind));
        Assert.Equal(new HashSet<Guid?> { old.Id, cleared.Id }, log.Select(d => d.PersonId).ToHashSet());
    }

    [Fact]
    public async Task Once_Kullanilanlar_Yeni_Ustte_Sonra_Duranlar_Koda_Gore()
    {
        var t = await Business();
        await Code("TST350");
        await Code("TST347", t.Id, daysAgo: 5);
        await Code("TST348", t.Id, daysAgo: 1);
        await Code("TST349");

        var list = await Admin.CardCodesAsync(default);

        Assert.Equal(["TST348", "TST347", "TST349", "TST350"], list.Select(c => c.Code));
        Assert.Equal((t.Id, "Örnek Kafe"), (list[0].TenantId, list[0].TenantName));
        Assert.Equal(((Guid?)null, (string?)null), (list[2].TenantId, list[2].TenantName));
    }

    [Fact]
    public async Task Silinmis_Isletmenin_Adi_Ve_Kimligi_Bos()
    {
        await Code("TST347", Guid.NewGuid());
        var row = Assert.Single(await Admin.CardCodesAsync(default));
        Assert.NotNull(row.UsedAt);
        Assert.Equal(((Guid?)null, (string?)null), (row.TenantId, row.TenantName));
    }

    [Fact]
    public async Task Gordum_Yalniz_Verilen_Kullanilmislari_Isaretler_Ilk_Zaman_Degismez()
    {
        var t = await Business();
        var used = await Code("TST347", t.Id);
        var other = await Code("TST348", t.Id);
        var unused = await Code("TST349");

        await Admin.MarkCardCodesSeenAsync([used.Id, unused.Id, Guid.NewGuid()], default);
        var first = await SeenAt(used);
        Assert.NotNull(first);
        Assert.Null(await SeenAt(unused));
        Assert.Null(await SeenAt(other));

        await Admin.MarkCardCodesSeenAsync([used.Id], default);
        Assert.Equal(first, await SeenAt(used));
    }

    [Fact]
    public async Task Bos_Liste_Zararsiz_Cok_Uzun_Liste_Reddedilir()
    {
        var used = await Code("TST347", Guid.NewGuid());
        await Admin.MarkCardCodesSeenAsync(null, default);
        await Admin.MarkCardCodesSeenAsync([], default);
        Assert.Null(await SeenAt(used));
        await Assert.ThrowsAsync<InvalidOperationException>(
            () => Admin.MarkCardCodesSeenAsync(Enumerable.Range(0, 501).Select(_ => Guid.NewGuid()).ToList(), default));
    }

    // ── Elle ekleme ve işaretleme ──

    [Fact]
    public async Task Kod_Eklenir_Yazimi_Sadelesir_Ayni_Kod_Ikinci_Kez_Eklenmez()
    {
        await Admin.AddCardCodeAsync(" tst-347 ", 30, default);
        var row = Assert.Single(await Admin.CardCodesAsync(default));
        Assert.Equal(("TST347", 30, (DateTime?)null, false), (row.Code, row.Days, row.UsedAt, row.MarkedByHand));
        await Assert.ThrowsAsync<InvalidOperationException>(() => Admin.AddCardCodeAsync("TST 347", 30, default));
    }

    [Theory]
    [InlineData(null, 30)]
    [InlineData("TST34", 30)]
    [InlineData("TST34567890123456", 30)]
    [InlineData("TŞT3478", 30)]
    [InlineData("TST347", 0)]
    [InlineData("TST347", 366)]
    public async Task Gecersiz_Kod_Ya_Da_Gun_Reddedilir(string? code, int days)
    {
        await Assert.ThrowsAsync<InvalidOperationException>(() => Admin.AddCardCodeAsync(code, days, default));
        Assert.Empty(await Admin.CardCodesAsync(default));
    }

    [Fact]
    public async Task Elle_Isaretlenen_Yeni_Sayilmaz_Geri_Alininca_Yeniden_Kullanilabilir()
    {
        var c = await Code("TST347");
        await Admin.SetCardCodeUsedAsync(c.Id, true, default);
        var row = Assert.Single(await Admin.CardCodesAsync(default));
        Assert.True(row.MarkedByHand);
        Assert.NotNull(row.SeenAt);

        await Admin.SetCardCodeUsedAsync(c.Id, false, default);
        row = Assert.Single(await Admin.CardCodesAsync(default));
        Assert.Equal((null, null, false), (row.UsedAt, row.SeenAt, row.MarkedByHand));
    }

    [Fact]
    public async Task Zaten_Kullanilmisi_Isaretlemek_Isletme_Kaydini_Bozmaz()
    {
        var t = await Business();
        var c = await Code("TST347", t.Id, daysAgo: 2);
        await Admin.SetCardCodeUsedAsync(c.Id, true, default);
        var row = Assert.Single(await Admin.CardCodesAsync(default));
        Assert.Equal((t.Id, c.UsedAt), (row.TenantId, row.UsedAt));
    }

    [Fact]
    public async Task Not_Kirpilir_Kullanilinca_Durur_Bos_Yazinca_Silinir()
    {
        var c = await Code("TST347");
        await Admin.SetCardCodeNoteAsync(c.Id, "  Işık Market'e verildi  ", default);
        await Admin.SetCardCodeUsedAsync(c.Id, true, default);
        Assert.Equal("Işık Market'e verildi", Assert.Single(await Admin.CardCodesAsync(default)).Note);

        await Admin.SetCardCodeNoteAsync(c.Id, "   ", default);
        Assert.Null(Assert.Single(await Admin.CardCodesAsync(default)).Note);
        await Assert.ThrowsAsync<InvalidOperationException>(() => Admin.SetCardCodeNoteAsync(c.Id, new string('a', 201), default));
        await Assert.ThrowsAsync<KeyNotFoundException>(() => Admin.SetCardCodeNoteAsync(Guid.NewGuid(), "x", default));
    }

    [Fact]
    public async Task Yalniz_Kullanilmamis_Kod_Silinir()
    {
        var free = await Code("TST347");
        var used = await Code("TST348", (await Business()).Id);
        await Admin.DeleteCardCodeAsync(free.Id, default);
        await Assert.ThrowsAsync<InvalidOperationException>(() => Admin.DeleteCardCodeAsync(used.Id, default));
        Assert.Equal("TST348", Assert.Single(await Admin.CardCodesAsync(default)).Code);
    }

    // ── E-posta haberi ──

    private CardCodeNotice Notice(IEmailSender mail, string? to = "biz@ornek.test")
        => new(_db, mail, new AppUrlOptions("http://x"), new BillingInfo(null, null, to, null), NullLogger<CardCodeNotice>.Instance);

    // Bitiş UTC'de 31 Aralık 22:00: Türkiye'de 1 Ocak.
    private static readonly RedeemCodeResult Result =
        new(30, new SubscriptionStatus(SubscriptionState.Trial, new DateTime(2026, 12, 31, 22, 0, 0, DateTimeKind.Utc), 40));

    [Fact]
    public async Task Haber_Isletmeyi_Kodu_Ve_Yeni_Bitisi_Soyler()
    {
        var mail = new FakeEmailSender();
        await Notice(mail).SendAsync((await Business()).Id, "tst 347", Result, default);

        var sent = Assert.Single(mail.Sent);
        Assert.Equal(("biz@ornek.test", "Kart kodu kullanıldı: Örnek Kafe"), (sent.To, sent.Subject));
        Assert.Contains("Örnek Kafe, TST-347 kodunu kullandı. 30 gün eklendi, yeni bitiş 1 Ocak 2027.", sent.TextBody);
        Assert.Contains("Yönetimde aç:\nhttp://x/yonetim/kodlar", sent.TextBody);
    }

    [Fact]
    public async Task Adres_Bosken_Gitmez_Gonderici_Hatasi_Yutulur()
    {
        var t = await Business();
        var mail = new FakeEmailSender();
        await Notice(mail, to: null).SendAsync(t.Id, "TST347", Result, default);
        Assert.Empty(mail.Sent);
        await Notice(new Broken()).SendAsync(t.Id, "TST347", Result, default);
    }

    [Fact]
    public async Task Uc_Reddedilen_Kodda_Haber_Yollamaz_Basarilida_Yollar()
    {
        var t = await Business();
        var mail = new FakeEmailSender();

        SubscriptionController Controller(bool reject)
        {
            var services = new ServiceCollection().AddLogging();
            services.AddSingleton<IRequestHandler<RedeemCodeCommand, RedeemCodeResult>>(new Stub(reject));
            return new SubscriptionController(new Mediator(services.BuildServiceProvider()),
                new FakeTenantProvider { CurrentTenantId = t.Id }, Notice(mail))
            {
                ControllerContext = new() { HttpContext = new DefaultHttpContext { User = new ClaimsPrincipal() } }
            };
        }

        await Assert.ThrowsAsync<InvalidOperationException>(() => Controller(true).Redeem(new("TST-347")));
        Assert.Empty(mail.Sent);

        var ok = Assert.IsType<OkObjectResult>(await Controller(false).Redeem(new("TST-347")));
        Assert.Same(Result, ok.Value);
        Assert.Single(mail.Sent);
    }

    private sealed class Stub(bool reject) : IRequestHandler<RedeemCodeCommand, RedeemCodeResult>
    {
        public Task<RedeemCodeResult> Handle(RedeemCodeCommand request, CancellationToken ct)
            => reject ? throw new InvalidOperationException("Bu kod daha önce kullanılmış.") : Task.FromResult(Result);
    }

    private sealed class Broken : IEmailSender
    {
        public Task SendAsync(string to, string subject, EmailContent body, CancellationToken ct) => throw new IOException("smtp");
    }
}
