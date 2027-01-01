using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Shift.API;
using Shift.Application.Common.Exceptions;
using Shift.Application.Common.Security;
using Shift.Application.Common.Services;
using Shift.Application.Features.Auth.ChangePassword;
using Shift.Domain.Common;
using Shift.Domain.Entities;
using Shift.Infrastructure.Persistence;

namespace Shift.Tests;

public class SecurityCheckTests
{
    private static ShiftDbContext Db(FakeTenantProvider tenant)
        => new(new DbContextOptionsBuilder<ShiftDbContext>().UseInMemoryDatabase(Guid.NewGuid().ToString()).Options, tenant);

    // İşletmeye ait her tablo süzgeçli olmalı: yeni eklenen bir tablo unutulursa başka işletme görür.
    [Fact]
    public void Isletme_Tablolarinin_Hepsinde_Suzgec_Var()
    {
        using var db = Db(new FakeTenantProvider());
        var open = db.Model.GetEntityTypes()
            .Where(t => typeof(ITenantEntity).IsAssignableFrom(t.ClrType) && t.BaseType is null && t.GetDeclaredQueryFilters().Count == 0)
            .Select(t => t.ClrType.Name).ToList();
        Assert.Empty(open);
    }

    [Theory]
    [InlineData("12345678")]
    [InlineData("Password123")]
    [InlineData("aaaaaaaaaa")]
    public void Cok_Bilinen_Sifre_Reddedilir(string password) => Assert.True(PasswordRules.IsCommon(password));

    [Fact]
    public void Siradan_Bir_Sifre_Gecer() => Assert.False(PasswordRules.IsCommon("Mavi-Kupa-42"));

    // RFC 6238 örnek anahtarı.
    private const string Secret = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";

    [Fact]
    public void Dogrulama_Kodu_Standartla_Ayni_Ve_Bir_Kez_Gecer()
    {
        var key = Totp.Decode(Secret)!;
        Assert.Equal("287082", Totp.Code(key, 59 / 30));

        var now = DateTimeOffset.FromUnixTimeSeconds(59);
        Assert.False(Totp.Verify(Secret, "000000", now));
        Assert.True(Totp.Verify(Secret, "287 082", now));
        Assert.False(Totp.Verify(Secret, "287082", now)); // aynı kod ikinci kez
        Assert.False(Totp.Verify(Secret, "287082", now.AddMinutes(5)));
        Assert.Equal(32, Totp.NewSecret().Length);
        Assert.Equal(20, Totp.Decode(Totp.NewSecret())!.Length);
    }

    [Fact]
    public void Ikinci_Adim_Aciksa_Sifre_Tek_Basina_Yetmez()
    {
        var secret = Totp.NewSecret();
        var config = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
        {
            ["Admin:Email"] = "yonetim@x.com",
            ["Admin:PasswordHash"] = BCrypt.Net.BCrypt.HashPassword("uzun-bir-yonetim-sifresi", 4),
            ["Admin:TotpSecret"] = secret,
            ["Jwt:Key"] = new string('k', 40),
            ["Jwt:Issuer"] = "test",
        }).Build();
        var code = Totp.Code(Totp.Decode(secret)!, DateTimeOffset.UtcNow.ToUnixTimeSeconds() / 30);

        Assert.Null(AdminAuth.Login(config, "yonetim@x.com", "uzun-bir-yonetim-sifresi"));
        Assert.Null(AdminAuth.Login(config, "yonetim@x.com", "yanlis", code));
        Assert.NotNull(AdminAuth.Login(config, "yonetim@x.com", "uzun-bir-yonetim-sifresi", code));
    }

    [Fact]
    public async Task Sifre_Degisince_Diger_Cihazlar_Cikar_Bu_Cihaz_Kalir()
    {
        var tenant = new FakeTenantProvider { CurrentTenantId = Guid.NewGuid() };
        using var db = Db(tenant);
        var user = new User { TenantId = tenant.CurrentTenantId!.Value, FullName = "Elif", Email = "e@x.com", PasswordHash = BCrypt.Net.BCrypt.HashPassword("Eski-Sifre-1", 4) };
        db.Users.Add(user);
        RefreshToken Session(string raw) => new()
        {
            TenantId = user.TenantId, UserId = user.Id, FamilyId = Guid.NewGuid(),
            TokenHash = TokenHasher.Hash(raw), ExpiresAt = DateTime.UtcNow.AddDays(30)
        };
        var (here, other) = (Session("bu-cihaz"), Session("diger"));
        db.RefreshTokens.AddRange(here, other);
        db.PushSubscriptions.Add(new PushSubscription { TenantId = user.TenantId, UserId = user.Id, Endpoint = "https://x/1", P256dh = "p", Auth = "a" });
        await db.SaveChangesAsync();
        var handler = new ChangePasswordHandler(db, new FakeCurrentUserProvider { CurrentUserId = user.Id });

        await Assert.ThrowsAsync<WrongPasswordException>(() =>
            handler.Handle(new ChangePasswordCommand("yanlis", "Yeni-Sifre-2", "bu-cihaz"), default));
        Assert.True(other.IsActive);

        await handler.Handle(new ChangePasswordCommand("Eski-Sifre-1", "Yeni-Sifre-2", "bu-cihaz"), default);

        Assert.True(here.IsActive);
        Assert.False(other.IsActive);
        Assert.Empty(db.PushSubscriptions);
        Assert.True(BCrypt.Net.BCrypt.Verify("Yeni-Sifre-2", user.PasswordHash));
    }
}
