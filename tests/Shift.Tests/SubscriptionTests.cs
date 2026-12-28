using System.IdentityModel.Tokens.Jwt;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.IdentityModel.Tokens;
using Shift.API;
using Shift.API.Middleware;
using Shift.Application.Common;
using Shift.Application.Common.Authorization;
using Shift.Application.Common.Behaviors;
using Shift.Application.Common.Exceptions;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;
using Shift.Application.Features.Admin;
using Shift.Application.Features.Subscription;
using Shift.Application.Features.Auth.Register;
using Shift.Application.Features.Auth.VerifyEmail;
using Shift.Application.Features.Feedbacks;
using Shift.Application.Features.Shifts.Create;
using Shift.Application.Features.Shifts.List;
using Shift.Application.Features.TimeClocks.ClockIn;
using Shift.Application.Features.TimeClocks.ClockOut;
using Shift.Domain.Entities;
using Shift.Infrastructure.Authentication;
using Shift.Infrastructure.Background;
using Shift.Infrastructure.Persistence;

namespace Shift.Tests;

// Deneme → ödeme → ek süre → salt okunur; e-posta doğrulama; yönetim ekranı.
public class SubscriptionTests
{
    private static readonly DateTime Now = new(2027, 3, 10, 9, 0, 0, DateTimeKind.Utc);
    private static Tenant T(double trial, double? paid = null, bool active = true) => new()
    {
        Name = "Kafe", IsActive = active, TrialEndsAt = Now.AddDays(trial), PaidUntil = paid is { } p ? Now.AddDays(p) : null
    };

    private static ShiftDbContext NewDb(Guid? tenant = null) => new(
        new DbContextOptionsBuilder<ShiftDbContext>().UseInMemoryDatabase(Guid.NewGuid().ToString()).Options,
        new FakeTenantProvider { CurrentTenantId = tenant });

    // ── Durum ──

    [Theory]
    [InlineData(30, null, SubscriptionState.Trial, 30)]
    [InlineData(0.01, null, SubscriptionState.Trial, 1)]    // son saatler de "1 gün"
    [InlineData(-0.01, null, SubscriptionState.ReadOnly, 0)] // denemenin ek süresi yok
    [InlineData(-40, 12.0, SubscriptionState.Active, 12)]
    [InlineData(10, 40.0, SubscriptionState.Active, 40)]       // deneme bitmeden ödedi
    [InlineData(-40, -2.0, SubscriptionState.Grace, 5)]
    [InlineData(-40, -7.01, SubscriptionState.ReadOnly, 0)]
    public void Durum_Tarihlerden_Hesaplanir(double trial, double? paid, SubscriptionState state, int left)
    {
        var s = SubscriptionRules.Of(T(trial, paid), Now);
        Assert.Equal((state, left, state != SubscriptionState.ReadOnly), (s.State, s.DaysLeft, s.CanWrite));
    }

    [Fact]
    public void Askidaki_Isletme_Sureye_Bakilmadan_Yazamaz()
        => Assert.False(SubscriptionRules.Of(T(10, 40, active: false), Now).CanWrite);

    [Fact]
    public void Odeme_Kalan_Surenin_Ustune_Eklenir_Kapali_Gunler_Yanmaz()
    {
        Assert.Equal(Now.AddDays(10).AddMonths(1), SubscriptionRules.AfterPayment(T(10), 1, Now));      // denemede
        Assert.Equal(Now.AddDays(5).AddMonths(12), SubscriptionRules.AfterPayment(T(-40, 5), 12, Now)); // dönem içinde
        Assert.Equal(Now.AddDays(-3).AddMonths(1), SubscriptionRules.AfterPayment(T(-40, -3), 1, Now)); // ek sürede
        Assert.Equal(Now.AddMonths(1), SubscriptionRules.AfterPayment(T(-40, -20), 1, Now));            // salt okunurken
        Assert.Equal(Now.AddMonths(1), SubscriptionRules.AfterPayment(T(-3), 1, Now));                  // deneme bitmişken
    }

    [Theory]
    [InlineData(0, 499)] [InlineData(10, 499)] [InlineData(11, 999)] [InlineData(30, 999)] [InlineData(31, 1799)]
    public void Fiyat_Kisi_Sayisindan(int people, int monthly) => Assert.Equal(monthly, Pricing.MonthlyFor(people));

    // ── Salt okunur kapısı ──

    // Kapı isteğin adına bakar: adı Command ya da Query ile bitmeyen istek gözden kaçardı.
    [Fact]
    public void Her_Istek_Ya_Command_Ya_Query()
        => Assert.All(typeof(AccessPolicy).Assembly.GetTypes().Where(t => !t.IsAbstract && typeof(IBaseRequest).IsAssignableFrom(t)),
            t => Assert.True(t.Name.EndsWith("Command") || t.Name.EndsWith("Query"), t.Name));

    [Fact]
    public async Task Sure_Bitince_Yazma_Durur_Okuma_Ve_Cikis_Surer()
    {
        var t = new Tenant { Name = "Kafe", TrialEndsAt = DateTime.UtcNow.AddMinutes(-1) };
        var db = NewDb(t.Id);
        db.Tenants.Add(t);
        await db.SaveChangesAsync();
        Task<int> Send<TReq>(TReq r) where TReq : notnull
            => new SubscriptionBehavior<TReq, int>(db, new FakeTenantProvider { CurrentTenantId = t.Id })
                .Handle(r, _ => Task.FromResult(1), default);
        var create = new CreateShiftCommand(Guid.NewGuid(), Guid.NewGuid(), null, Now, Now.AddHours(8), null);

        var ex = await Assert.ThrowsAsync<SubscriptionInactiveException>(() => Send(create));
        Assert.Equal(402, GlobalExceptionHandler.Describe(ex).Status);
        await Assert.ThrowsAsync<SubscriptionInactiveException>(() => Send(new ClockInCommand(Guid.NewGuid(), ClockMethod.QR, "x")));
        Assert.Equal(1, await Send(new ClockOutCommand("x")));
        Assert.Equal(1, await Send(new ListShiftsQuery(Guid.NewGuid(), Now, Now)));

        t.TrialEndsAt = DateTime.UtcNow.AddDays(1);
        await db.SaveChangesAsync();
        Assert.Equal(1, await Send(create));
    }

    // ── Kayıt ve e-posta doğrulama ──

    internal static NewSignupNotice Notice(IEmailSender mail, string? to = null)
        => new(mail, new AppUrlOptions("http://x"), new BillingInfo(null, null, to, null), NullLogger<NewSignupNotice>.Instance);

    [Fact]
    public async Task Yeni_Kayit_Haberi_Bize_Gider_Iletisim_Bilgisi_Tasimaz()
    {
        var db = NewDb();
        var mail = new FakeEmailSender();
        await new RegisterHandler(db, new EmailVerificationService(db, mail, new AppUrlOptions("http://x")), Notice(mail, "biz@ornek.test"), NullLogger<RegisterHandler>.Instance)
            .Handle(new RegisterCommand("Köşe\r\nBcc: x kotu.com", 1, "Ayşe Yılmaz", "s@x.com", "uzun-sifre", KvkkText.Version, "05321234567"), default);

        Assert.Equal(2, mail.Sent.Count); // müşteriye doğrulama, bize haber
        var notice = Assert.Single(mail.Sent, m => m.To == "biz@ornek.test");
        Assert.Equal("Yeni kayıt: Köşe Bcc: x kotu. com", notice.Subject); // satır sonu ve bağlantı temizlendi
        Assert.Contains("Ayşe Yılmaz", notice.TextBody);
        Assert.Contains("(restoran)", notice.TextBody);
        Assert.Contains("http://x/yonetim/isletmeler", notice.TextBody);
        Assert.DoesNotContain("s@x.com", notice.TextBody + notice.HtmlBody);
        Assert.DoesNotContain("532", notice.TextBody + notice.HtmlBody);
        Assert.DoesNotContain("Merhaba", notice.TextBody);
        Assert.DoesNotContain("yanıtlayabilirsin", notice.TextBody + notice.HtmlBody);
    }

    [Fact]
    public void Isletmenin_Abonelik_Sayfasinda_Tutar_Yok()
        => Assert.DoesNotContain(typeof(SubscriptionDto).GetProperties().Concat(typeof(BranchPeopleDto).GetProperties()), p => p.PropertyType == typeof(decimal));

    private static async Task<(ShiftDbContext Db, FakeEmailSender Mail, User Owner)> RegisterAsync()
    {
        var db = NewDb();
        var mail = new FakeEmailSender();
        await new RegisterHandler(db, new EmailVerificationService(db, mail, new AppUrlOptions("http://x")), Notice(mail), NullLogger<RegisterHandler>.Instance)
            .Handle(new RegisterCommand("Kafe", 0, "Sahip", "s@x.com", "uzun-sifre", KvkkText.Version), default);
        return (db, mail, await db.Users.IgnoreQueryFilters().SingleAsync());
    }

    [Fact]
    public async Task Kayit_30_Gun_Deneme_Baslatir_Ve_Dogrulama_Gonderir()
    {
        var (db, mail, owner) = await RegisterAsync();
        Assert.Equal(30, SubscriptionRules.Of(await db.Tenants.SingleAsync(), DateTime.UtcNow).DaysLeft);
        Assert.Null(owner.EmailVerifiedAt);

        var token = CreateStaffTests.ExtractToken(Assert.Single(mail.Sent).HtmlBody, "eposta-dogrula");
        await new VerifyEmailHandler(db).Handle(new(token), default);
        Assert.NotNull(owner.EmailVerifiedAt);
        await Assert.ThrowsAsync<InvalidOperationException>(() => new VerifyEmailHandler(db).Handle(new(token), default));
    }

    private sealed class BrokenEmailSender : IEmailSender
    {
        public Task SendAsync(string to, string subject, EmailContent html, CancellationToken ct) => throw new IOException("smtp");
    }

    [Fact]
    public async Task Eposta_Gitmezse_Kayit_Bozulmaz()
    {
        var db = NewDb();
        await new RegisterHandler(db, new EmailVerificationService(db, new BrokenEmailSender(), new AppUrlOptions("http://x")), Notice(new BrokenEmailSender(), "biz@ornek.test"), NullLogger<RegisterHandler>.Instance)
            .Handle(new RegisterCommand("Kafe", 0, "Sahip", "s@x.com", "uzun-sifre", KvkkText.Version), default);
        Assert.Equal(1, await db.Users.IgnoreQueryFilters().CountAsync());
    }

    // ── Bitiş hatırlatmaları ──

    [Fact]
    public async Task Hatirlatma_7_Ve_1_Gun_Kala_Birer_Kez_Sure_Uzayinca_Yeniden()
    {
        var (db, mail, _) = await RegisterAsync();
        db.Roles.Add(new Role { Id = Guid.Parse("11111111-1111-1111-1111-111111111111"), Type = RoleType.Owner, Name = "Sahip" });
        var t = await db.Tenants.SingleAsync();
        t.TrialEndsAt = Now;
        await db.SaveChangesAsync();
        mail.Sent.Clear();
        async Task<int> Run(double daysBefore, IEmailSender? sender = null)
            => await new SubscriptionReminders(db, sender ?? mail, new AppUrlOptions("http://x"), NullLogger<SubscriptionReminders>.Instance)
                .RunAsync(t.TrialEndsAt.AddDays(-daysBefore), default);

        Assert.Equal(0, await Run(8));
        Assert.Equal(0, await Run(7, new BrokenEmailSender())); // gitmedi → işaretlenmez
        Assert.Equal(1, await Run(6.9));
        Assert.Equal(0, await Run(5));
        Assert.Equal(1, await Run(0.9));
        Assert.Equal(0, await Run(0.1));
        Assert.Equal(0, await Run(-1)); // bittikten sonra yok
        Assert.All(mail.Sent, m => Assert.Contains("10 Mart 2027", m.HtmlBody));

        t.TrialEndsAt = Now.AddDays(20);
        await db.SaveChangesAsync();
        Assert.Equal(1, await Run(6));
    }

    // ── Yönetim ekranı ──

    [Fact]
    public async Task Yonetim_Sure_Ekler_Duzeltir_Askiya_Alir_Ve_Kaydeder()
    {
        var db = NewDb();
        var t = new Tenant { Name = "Kafe" };
        db.Tenants.Add(t);
        await db.SaveChangesAsync();
        var admin = new TenantAdminService(db);
        var end = t.TrialEndsAt;

        await admin.AddDaysAsync(t.Id, 15, " pilot ", "k@x.com", default);
        Assert.Equal(end.AddDays(15), t.TrialEndsAt);
        await admin.AddDaysAsync(t.Id, -5, null, "k@x.com", default);
        Assert.Equal(end.AddDays(10), t.TrialEndsAt);
        await admin.SetSuspendedAsync(t.Id, true, null, "k@x.com", default);
        await admin.SetSuspendedAsync(t.Id, true, null, "k@x.com", default); // ikinci kez kayıt düşmez
        Assert.False(t.IsActive);
        await admin.SetSuspendedAsync(t.Id, false, null, "k@x.com", default);
        await admin.MarkPaidAsync(t.Id, 1, 499, null, "k@x.com", default);
        Assert.Equal(end.AddDays(10).AddMonths(1), t.PaidUntil);

        var events = await admin.EventsAsync(t.Id, default);
        Assert.Equal(5, events.Count);
        Assert.Contains(events, e => e is { Days: 15, Note: "pilot", By: "k@x.com" });
        await Assert.ThrowsAsync<InvalidOperationException>(() => admin.AddDaysAsync(t.Id, 0, null, "k", default));
        await Assert.ThrowsAsync<KeyNotFoundException>(() => admin.AddDaysAsync(Guid.NewGuid(), 1, null, "k", default));
    }

    // "30 gün ücretsiz ver": süresi bitmiş deneme bugünden 30 gün açılır; ödeme kaydı oluşmaz.
    [Fact]
    public async Task Biten_Deneme_30_Gun_Daha_Acilir()
    {
        var db = NewDb();
        var t = new Tenant { Name = "Kafe", TrialEndsAt = DateTime.UtcNow.AddDays(-12) };
        db.Tenants.Add(t);
        await db.SaveChangesAsync();
        Assert.False(SubscriptionRules.Of(t, DateTime.UtcNow).CanWrite);

        await new TenantAdminService(db).AddDaysAsync(t.Id, 30, "Ücretsiz süre", "k@x.com", default);

        var status = SubscriptionRules.Of(t, DateTime.UtcNow);
        Assert.Equal((SubscriptionState.Trial, 30), (status.State, status.DaysLeft));
        Assert.Null(t.PaidUntil);
    }

    // ── İlgi isteyenler ──

    private static List<AttentionReason> Attention(double trial = 20, double? paid = null, bool active = true, double age = 10,
        bool setup = true, double? seen = 0, double? note = null, int? call = null, int messages = 0)
        => AttentionRules.Of(new(Now.AddDays(-age), SubscriptionRules.Of(T(trial, paid, active), Now), setup,
            seen is { } s ? Now.AddDays(-s) : null, note is { } n ? Now.AddDays(-n) : null,
            call is { } c ? DateOnly.FromDateTime(Now).AddDays(c) : null, messages), Now);

    [Fact]
    public void Ilgi_Listesi_Nedenleri()
    {
        Assert.Empty(Attention());
        Assert.Equal([AttentionReason.SetupStuck], Attention(setup: false));
        Assert.Empty(Attention(setup: false, age: 1));             // yeni kayıt, daha kuruyor
        Assert.Equal([AttentionReason.Idle], Attention(seen: 8));
        Assert.Equal([AttentionReason.Idle], Attention(seen: null)); // hiç girilmemiş
        Assert.Equal([AttentionReason.Ending], Attention(trial: 6));
        Assert.Equal([AttentionReason.Ending], Attention(trial: -40, paid: 5));
        Assert.Equal([AttentionReason.Overdue], Attention(trial: -40, paid: -2));
        Assert.Equal([AttentionReason.Ended], Attention(trial: -3, seen: 9, setup: false)); // kapalıyken kullanım sorulmaz
        Assert.Empty(Attention(trial: -15));
        Assert.Equal([AttentionReason.CallBack, AttentionReason.Message], Attention(active: false, call: 0, messages: 2));
        Assert.Equal([AttentionReason.CallBack], Attention(call: -3, note: 5));
    }

    [Fact]
    public void Gorusulen_Isletme_Listeden_Iner()
    {
        Assert.Empty(Attention(setup: false, seen: 9, note: 1));
        Assert.Equal([AttentionReason.SetupStuck], Attention(setup: false, note: 8));
        Assert.Empty(Attention(setup: false, note: 8, call: 2));
        Assert.Empty(Attention(trial: 6, note: 0));
        Assert.Equal([AttentionReason.Ending], Attention(trial: 1, note: 10)); // uyarı başlamadan önceki görüşme sayılmaz
        Assert.Equal([AttentionReason.Ended], Attention(trial: -1, note: 3));
        Assert.Empty(Attention(trial: -2, note: 1));
    }

    [Fact]
    public async Task Yonetim_Not_Telefon_Mesaj()
    {
        var (db, _, owner) = await RegisterAsync();
        db.Roles.Add(new Role { Id = Guid.Parse("11111111-1111-1111-1111-111111111111"), Type = RoleType.Owner, Name = "Sahip" });
        await db.SaveChangesAsync();
        var admin = new TenantAdminService(db);
        var id = owner.TenantId;
        async Task<AdminTenantDto> Row() => Assert.Single(await admin.ListAsync(default));
        var today = DateOnly.FromDateTime(BusinessTime.Now());

        Assert.Equal(new SetupProgress(false, false, false, false, false), (await Row()).Setup);

        await admin.SetPhoneAsync(id, " 0532 123 45 67 ", default);
        Assert.Equal("0532 123 45 67", (await Row()).OwnerPhone);
        await Assert.ThrowsAsync<InvalidOperationException>(() => admin.SetPhoneAsync(id, "abc", default));
        await admin.SetPhoneAsync(id, "", default);
        Assert.Null((await Row()).OwnerPhone);

        await admin.AddNoteAsync(id, " Cuma arayacağım ", today, "k@x.com", default);
        Assert.Equal([AttentionReason.CallBack], (await Row()).Attention);
        await admin.AddNoteAsync(id, "Konuştuk", null, "k@x.com", default);
        Assert.Null((await Row()).CallBackOn);
        await Assert.ThrowsAsync<InvalidOperationException>(() => admin.AddNoteAsync(id, " ", null, "k", default));
        await Assert.ThrowsAsync<InvalidOperationException>(() => admin.AddNoteAsync(id, "x", today.AddDays(-1), "k", default));

        var send = new SendFeedbackHandler(db, new FakeTenantProvider { CurrentTenantId = id }, new FakeCurrentUserProvider { CurrentUserId = owner.Id });
        await send.Handle(new(FeedbackKind.Idea, " Koyu tema olsun "), default);
        var m = Assert.Single(await admin.OpenMessagesAsync(default));
        Assert.Equal(("Kafe", "Sahip", "Koyu tema olsun"), (m.TenantName, m.From, m.Text));
        Assert.Equal([AttentionReason.Message], (await Row()).Attention);
        await admin.HandleMessageAsync(m.Id, default);
        Assert.Empty(await admin.OpenMessagesAsync(default));

        var h = await admin.HistoryAsync(id, default);
        Assert.Equal((0, 2, 1), (h.Events.Count, h.Notes.Count, h.Messages.Count));
        Assert.NotNull(h.Messages[0].HandledAt);
    }

    [Theory]
    [InlineData(null, true)] [InlineData("", true)] [InlineData("0532 123 45 67", true)] [InlineData("+90 (532) 123-4567", true)]
    [InlineData("12345", false)] [InlineData("0532 123 45 6x", false)] [InlineData("javascript:1234567890", false)]
    public void Telefon_Denetimi(string? phone, bool ok)
        => Assert.Equal(ok, new RegisterValidator().Validate(new RegisterCommand("Kafe", 0, "S", "s@x.com", "uzun-sifre", KvkkText.Version, phone, TermsAccepted: true)).IsValid);

    // Süresi biten işletme de yazabilir.
    [Fact]
    public void Mesaj_Salt_Okunurken_De_Acik()
        => Assert.False(SubscriptionGate.Closes(new SendFeedbackCommand(FeedbackKind.Question, "x")));

    // Kurucu işletmelerin personel ücretini görmez: listede tek para alanı abonelik bedelidir.
    [Fact]
    public void Yonetim_Listesinde_Ucret_Yok()
        => Assert.Equal(["Monthly"], typeof(AdminTenantDto).GetProperties()
            .Where(p => p.PropertyType == typeof(decimal) || p.PropertyType == typeof(decimal?)).Select(p => p.Name));

    private static IConfiguration Config(string? hash, string email = "kurucu@x.com") => new ConfigurationBuilder()
        .AddInMemoryCollection(new Dictionary<string, string?>
        {
            ["Jwt:Key"] = new string('k', 48), ["Jwt:Issuer"] = "i", ["Jwt:Audience"] = "ShiftleClient", ["Jwt:AccessTokenMinutes"] = "15",
            ["Admin:Email"] = email, ["Admin:PasswordHash"] = hash
        }).Build();

    [Fact]
    public void Yonetim_Girisi_Ayri_Ve_Ayarsizken_Kapali()
    {
        var hash = BCrypt.Net.BCrypt.HashPassword("dogru-sifre-123", 4);
        var c = Config(hash);
        var token = AdminAuth.Login(c, "KURUCU@x.com", "dogru-sifre-123");
        Assert.NotNull(token);
        Assert.Null(AdminAuth.Login(c, "kurucu@x.com", "yanlis"));
        Assert.Null(AdminAuth.Login(c, "baska@x.com", "dogru-sifre-123"));
        Assert.Null(AdminAuth.Login(Config(null), "kurucu@x.com", ""));
        Assert.Null(AdminAuth.Login(Config("", ""), "", ""));

        var jwt = new JwtSecurityTokenHandler();
        jwt.ValidateToken(token, AdminAuth.Validation(c), out _);
        // İşletme oturumu yönetimde geçmez; şifre değişince eski yönetim oturumu da geçmez.
        var tenantToken = new JwtTokenGenerator(c).GenerateToken(new User { FullName = "S", Email = "s@x.com" }, [RoleType.Owner]);
        Assert.ThrowsAny<SecurityTokenException>(() => jwt.ValidateToken(tenantToken, AdminAuth.Validation(c), out _));
        Assert.ThrowsAny<SecurityTokenException>(() => jwt.ValidateToken(token,
            AdminAuth.Validation(Config(BCrypt.Net.BCrypt.HashPassword("yeni-sifre-1234", 4))), out _));
    }
}
