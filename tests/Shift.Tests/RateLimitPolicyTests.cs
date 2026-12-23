using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.Extensions.Configuration;
using Shift.API.Controllers;
using Shift.API.RateLimiting;

namespace Shift.Tests;

// Rate limit KONFİG'ini sabitler (middleware sayaç testi zaman bağımlı/kırılgan olurdu;
// canlı 429 davranışı curl ile doğrulanır). Değerler bilinçli: auth-strict e-posta
// bombardımanını keser, işletme girişinde yalnız hatalı denemeler sayılır.
public class RateLimitPolicyTests
{
    [Fact]
    public void AuthStrict_5_Istek_15_Dakika_Kuyruksuz()
    {
        var w = AuthRateLimitPolicies.StrictWindow();
        Assert.Equal(5, w.PermitLimit);
        Assert.Equal(TimeSpan.FromMinutes(15), w.Window);
        Assert.Equal(0, w.QueueLimit); // aşan istek beklemez, anında 429
    }

    [Fact]
    public void AuthLogin_10_Istek_5_Dakika_Kuyruksuz()
    {
        var w = AuthRateLimitPolicies.LoginWindow();
        Assert.Equal(10, w.PermitLimit);
        Assert.Equal(TimeSpan.FromMinutes(5), w.Window);
        Assert.Equal(0, w.QueueLimit);
    }

    // Bir kafenin ekibi aynı Wi-Fi'dan (tek IP) aynı gün katılır: dar sınır altıncı kişiyi kapıda bırakıyordu.
    [Fact]
    public void Davet_Kabulu_Ayri_Ve_Genis_Sinirda()
    {
        Assert.Equal(60, AuthRateLimitPolicies.InviteWindow().PermitLimit);
        Assert.Equal(AuthRateLimitPolicies.AuthInvite, Policy(nameof(AuthController.AcceptInvite)));
        Assert.Equal(AuthRateLimitPolicies.AuthStrict, Policy(nameof(AuthController.ForgotPassword)));
    }

    // ── İşletme girişi: yalnız hatalı deneme sayılır ──

    private sealed class Clock : TimeProvider
    {
        public DateTimeOffset Now = new(2026, 12, 23, 9, 0, 0, TimeSpan.Zero);
        public override DateTimeOffset GetUtcNow() => Now;
    }

    // Filtreden bir istek geçirir; 429 döndüyse true.
    private static async Task<bool> BlockedAsync(FailedLoginLimiter limiter, string ip, Exception? result)
    {
        var http = new DefaultHttpContext();
        http.Connection.RemoteIpAddress = System.Net.IPAddress.Parse(ip);
        var action = new ActionContext(http, new(), new());
        var executing = new ActionExecutingContext(action, [], new Dictionary<string, object?>(), new object());
        await new FailedLoginLimitFilter(limiter, new ConfigurationBuilder().Build()).OnActionExecutionAsync(executing,
            () => Task.FromResult(new ActionExecutedContext(action, [], new object()) { Exception = result }));
        return executing.Result is StatusCodeResult { StatusCode: 429 };
    }

    [Fact]
    public async Task Ayni_Wifidan_Dogru_Girisler_Sinira_Takilmaz()
    {
        var limiter = new FailedLoginLimiter(new Clock());
        for (var i = 0; i < 50; i++) Assert.False(await BlockedAsync(limiter, "203.0.113.7", null));
        for (var i = 0; i < 50; i++) Assert.False(await BlockedAsync(limiter, "203.0.113.7", new InvalidOperationException())); // sunucu/form hatası
    }

    [Fact]
    public async Task On_Hatali_Denemeden_Sonra_Beklenir_Dogru_Giris_Sayaci_Sifirlamaz()
    {
        var clock = new Clock();
        var limiter = new FailedLoginLimiter(clock);
        var wrong = new UnauthorizedAccessException();
        for (var i = 0; i < 10; i++)
        {
            Assert.False(await BlockedAsync(limiter, "203.0.113.7", wrong));
            if (i < 9) Assert.False(await BlockedAsync(limiter, "203.0.113.7", null));
        }
        Assert.True(await BlockedAsync(limiter, "203.0.113.7", null)); // bu ağdan artık herkes bekler
        Assert.False(await BlockedAsync(limiter, "203.0.113.8", wrong)); // başka ağ etkilenmez
        clock.Now += FailedLoginLimiter.Window;
        Assert.False(await BlockedAsync(limiter, "203.0.113.7", null));
    }

    [Fact]
    public void Ayni_Anda_Gelen_Tahminler_De_Sinirli()
    {
        var limiter = new FailedLoginLimiter(new Clock());
        var reserved = 0;
        Parallel.For(0, 200, _ => { if (limiter.TryReserve("x") is not null) Interlocked.Increment(ref reserved); });
        Assert.Equal(FailedLoginLimiter.MaxFailures, reserved);
    }

    [Fact]
    public void Giris_Ucu_Sinira_Bagli()
    {
        Assert.Single(typeof(AuthController).GetMethod(nameof(AuthController.Login))!.GetCustomAttributes(typeof(ServiceFilterAttribute<FailedLoginLimitFilter>), false));
        Assert.Equal(AuthRateLimitPolicies.AuthLogin, typeof(AdminController).GetMethod(nameof(AdminController.Login))!
            .GetCustomAttributes(typeof(EnableRateLimitingAttribute), false).Cast<EnableRateLimitingAttribute>().Single().PolicyName);
    }

    private static string? Policy(string action) => typeof(AuthController).GetMethod(action)!
        .GetCustomAttributes(typeof(EnableRateLimitingAttribute), inherit: false)
        .Cast<EnableRateLimitingAttribute>().SingleOrDefault()?.PolicyName;

    // Policy adları controller attribute'larında string olarak yaşar — yanlışlıkla
    // yeniden adlandırma limitleri sessizce devre dışı bırakırdı.
    [Fact]
    public void Policy_Adlari_Sabit()
    {
        Assert.Equal("auth-strict", AuthRateLimitPolicies.AuthStrict);
        Assert.Equal("auth-login", AuthRateLimitPolicies.AuthLogin);
    }

    // Register hesap YARATAN anonim uç — attribute yanlışlıkla silinirse enumeration/spam
    // hesap kapısı sessizce yeniden açılır. Eşlemeyi sabitle.
    [Fact]
    public void Register_AuthStrict_Politikasina_Bagli()
    {
        var attr = typeof(AuthController).GetMethod(nameof(AuthController.Register))!
            .GetCustomAttributes(typeof(EnableRateLimitingAttribute), inherit: false)
            .Cast<EnableRateLimitingAttribute>()
            .SingleOrDefault();

        Assert.NotNull(attr);
        Assert.Equal(AuthRateLimitPolicies.AuthStrict, attr!.PolicyName);
    }
}
