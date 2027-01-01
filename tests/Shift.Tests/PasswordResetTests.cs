using Microsoft.EntityFrameworkCore;
using Shift.Application.Common;
using Shift.Application.Common.Services;
using Shift.Application.Features.Auth.AcceptInvite;
using Shift.Application.Features.Auth.ForgotPassword;
using Shift.Application.Features.Auth.ResetPassword;
using Shift.Domain.Entities;
using Shift.Infrastructure.Persistence;

namespace Shift.Tests;

// Şifremi unuttum + sıfırlama: token hash'li ve süreli (+1 saat), tek kullanım.
// Enumeration koruması: olmayan e-posta da sessizce "tamam" — davranış farkı yok.
public class PasswordResetTests
{
    private static async Task<(ShiftDbContext db, User user)> SetupAsync()
    {
        var tenantId = Guid.NewGuid();
        var tenantProvider = new FakeTenantProvider { CurrentTenantId = tenantId };
        var options = new DbContextOptionsBuilder<ShiftDbContext>()
            .UseInMemoryDatabase(databaseName: Guid.NewGuid().ToString())
            .Options;
        var db = new ShiftDbContext(options, tenantProvider);

        var user = new User
        {
            TenantId = tenantId,
            FullName = "Ayşe Yılmaz",
            Email = "ayse@kafe.com",
            PasswordHash = BCrypt.Net.BCrypt.HashPassword("EskiSifre1"),
            IsActive = true,
        };
        db.Users.Add(user);
        await db.SaveChangesAsync();
        return (db, user);
    }

    private static ForgotPasswordHandler Forgot(ShiftDbContext db, FakeEmailSender email) =>
        new(db, email, new AppUrlOptions("http://localhost:3000"),
            new InvitationService(db, email, new AppUrlOptions("http://localhost:3000")));

    // Davetini kabul etmemiş kişi "şifremi unuttum" derse sıfırlama değil davet bağlantısı gider:
    // KVKK onayı yalnız davet ekranında alınır.
    [Fact]
    public async Task Davet_Bekleyene_Sifirlama_Degil_Davet_Gider()
    {
        var (seed, user) = await SetupAsync();
        user.IsActive = false;
        user.PasswordHash = "";
        await seed.SaveChangesAsync();
        var email = new FakeEmailSender();

        await Forgot(seed, email).Handle(new ForgotPasswordCommand("ayse@kafe.com"), CancellationToken.None);

        CreateStaffTests.ExtractToken(Assert.Single(email.Sent).HtmlBody, "davet");
        var token = await seed.OneTimeTokens.IgnoreQueryFilters().SingleAsync();
        Assert.Equal((TokenPurpose.Invite, user.TenantId), (token.Purpose, token.TenantId));
    }

    [Fact]
    public async Task Davet_Bekleyen_Eski_Sifirlama_Baglantisiyla_Sifre_Koyamaz()
    {
        var (db, user) = await SetupAsync();
        var email = new FakeEmailSender();
        await Forgot(db, email).Handle(new ForgotPasswordCommand("ayse@kafe.com"), CancellationToken.None);
        var raw = CreateStaffTests.ExtractToken(email.Sent[0].HtmlBody, "sifre-sifirla");
        user.PasswordHash = "";
        await db.SaveChangesAsync();

        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            new ResetPasswordHandler(db).Handle(new ResetPasswordCommand(raw, "YepyeniSifre2"), CancellationToken.None));
        Assert.Equal("", (await db.Users.SingleAsync()).PasswordHash);
    }

    // ── 1) Uçtan uca: forgot → e-postadaki linkle reset → yeni şifre geçerli ──
    [Fact]
    public async Task Forgot_Reset_Akisi_Sifreyi_Degistirir()
    {
        var (db, user) = await SetupAsync();
        var email = new FakeEmailSender();

        await Forgot(db, email).Handle(new ForgotPasswordCommand("ayse@kafe.com"), CancellationToken.None);

        var sent = Assert.Single(email.Sent);
        Assert.Equal("ayse@kafe.com", sent.To);
        var rawToken = CreateStaffTests.ExtractToken(sent.HtmlBody, "sifre-sifirla");

        // Token: Reset amaçlı, ~1 saatlik pencere, hash'li saklama.
        var token = await db.OneTimeTokens.IgnoreQueryFilters().SingleAsync(t => t.UserId == user.Id);
        Assert.Equal(TokenPurpose.PasswordReset, token.Purpose);
        Assert.True(token.ExpiresAt <= DateTime.UtcNow.AddHours(1).AddMinutes(1));
        Assert.NotEqual(rawToken, token.TokenHash);

        await new ResetPasswordHandler(db).Handle(
            new ResetPasswordCommand(rawToken, "YepyeniSifre2"), CancellationToken.None);

        var updated = await db.Users.IgnoreQueryFilters().FirstAsync(u => u.Id == user.Id);
        Assert.True(BCrypt.Net.BCrypt.Verify("YepyeniSifre2", updated.PasswordHash));
        Assert.False(BCrypt.Net.BCrypt.Verify("EskiSifre1", updated.PasswordHash));
        Assert.True((await db.OneTimeTokens.IgnoreQueryFilters().SingleAsync(t => t.UserId == user.Id)).IsUsed);
    }

    // ── 2) Olmayan e-posta: hata YOK, e-posta da YOK (enumeration koruması) ──
    [Fact]
    public async Task Olmayan_Eposta_Sessizce_Gecilir()
    {
        var (db, _) = await SetupAsync();
        var email = new FakeEmailSender();

        // Handler fırlatmaz → controller her durumda aynı 200'ü döner.
        await Forgot(db, email).Handle(
            new ForgotPasswordCommand("tanimsiz@kafe.com"), CancellationToken.None);

        Assert.Empty(email.Sent);
        Assert.Empty(await db.OneTimeTokens.IgnoreQueryFilters().ToListAsync());
    }

    // ── 3) Kullanılmış reset token'ı ikinci kez → reddedilir ──
    [Fact]
    public async Task Kullanilmis_Token_Reddedilir()
    {
        var (db, _) = await SetupAsync();
        var email = new FakeEmailSender();
        await Forgot(db, email).Handle(new ForgotPasswordCommand("ayse@kafe.com"), CancellationToken.None);
        var rawToken = CreateStaffTests.ExtractToken(email.Sent.Single().HtmlBody, "sifre-sifirla");

        await new ResetPasswordHandler(db).Handle(
            new ResetPasswordCommand(rawToken, "YepyeniSifre2"), CancellationToken.None);

        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            new ResetPasswordHandler(db).Handle(
                new ResetPasswordCommand(rawToken, "UcuncuSifre3"), CancellationToken.None));
    }

    // ── 4) Süresi dolmuş reset token'ı → reddedilir ──
    [Fact]
    public async Task Suresi_Dolmus_Token_Reddedilir()
    {
        var (db, user) = await SetupAsync();
        var email = new FakeEmailSender();
        await Forgot(db, email).Handle(new ForgotPasswordCommand("ayse@kafe.com"), CancellationToken.None);
        var rawToken = CreateStaffTests.ExtractToken(email.Sent.Single().HtmlBody, "sifre-sifirla");

        var token = await db.OneTimeTokens.IgnoreQueryFilters().SingleAsync(t => t.UserId == user.Id);
        token.ExpiresAt = DateTime.UtcNow.AddMinutes(-1);
        await db.SaveChangesAsync();

        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            new ResetPasswordHandler(db).Handle(
                new ResetPasswordCommand(rawToken, "YepyeniSifre2"), CancellationToken.None));
    }

    // ── 5) İki ardışık forgot: yalnız SON reset linki çalışır, eskisi iptal ──
    // (ResendInvite'taki "iki resend → yalnız son link geçer" deseninin reset karşılığı:
    // iptal edilmezse her forgot bir çalışan reset linki daha bırakır.)
    [Fact]
    public async Task Iki_Forgot_Yalniz_Son_Token_Calisir()
    {
        var (db, user) = await SetupAsync();
        var email = new FakeEmailSender();
        var forgot = Forgot(db, email);

        await forgot.Handle(new ForgotPasswordCommand("ayse@kafe.com"), CancellationToken.None);
        await forgot.Handle(new ForgotPasswordCommand("ayse@kafe.com"), CancellationToken.None);

        var raw = email.Sent
            .Select(s => CreateStaffTests.ExtractToken(s.HtmlBody, "sifre-sifirla"))
            .ToList();
        var reset = new ResetPasswordHandler(db);

        // İlk link iptal edilmiş olmalı — kullanılamaz.
        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            reset.Handle(new ResetPasswordCommand(raw[0], "YepyeniSifre2"), CancellationToken.None));

        // İkinci (son) link çalışır.
        await reset.Handle(new ResetPasswordCommand(raw[1], "YepyeniSifre2"), CancellationToken.None);
        var updated = await db.Users.IgnoreQueryFilters().FirstAsync(u => u.Id == user.Id);
        Assert.True(BCrypt.Net.BCrypt.Verify("YepyeniSifre2", updated.PasswordHash));

        // DB'de aktif token kalmadı: ilki iptal (forgot#2), ikincisi kullanıldı (reset).
        Assert.Empty(await db.OneTimeTokens.IgnoreQueryFilters()
            .Where(t => t.UserId == user.Id && !t.IsUsed).ToListAsync());
    }

    // ── 6) Reset açık oturumları düşürür (refresh token'lar iptal) ──
    [Fact]
    public async Task Reset_Acik_Oturumlari_Iptal_Eder()
    {
        var (db, user) = await SetupAsync();
        db.RefreshTokens.Add(new RefreshToken
        {
            TenantId = user.TenantId,
            UserId = user.Id,
            TokenHash = "oturum-hash",
            ExpiresAt = DateTime.UtcNow.AddDays(7),
        });
        await db.SaveChangesAsync();

        var email = new FakeEmailSender();
        await Forgot(db, email).Handle(new ForgotPasswordCommand("ayse@kafe.com"), CancellationToken.None);
        var rawToken = CreateStaffTests.ExtractToken(email.Sent.Single().HtmlBody, "sifre-sifirla");
        await new ResetPasswordHandler(db).Handle(
            new ResetPasswordCommand(rawToken, "YepyeniSifre2"), CancellationToken.None);

        var session = await db.RefreshTokens.IgnoreQueryFilters().SingleAsync(rt => rt.UserId == user.Id);
        Assert.True(session.IsRevoked); // şifre değişti → eski oturum güvenilmez
    }

    // Kayıt, davet ve sıfırlama aynı en kısa şifreyi ister.
    [Theory]
    [InlineData("1234567", false)]
    [InlineData("12345678", false)] // çok bilinen şifre
    [InlineData("k7m2p9xq", true)]
    public void Yeni_Sifre_Her_Yerde_En_Az_Sekiz_Karakter(string password, bool ok)
    {
        Assert.Equal(ok, new ResetPasswordValidator().Validate(new ResetPasswordCommand("t", password)).IsValid);
        Assert.Equal(ok, new AcceptInviteValidator().Validate(new AcceptInviteCommand("t", password, KvkkText.Version)).IsValid);
    }
}
