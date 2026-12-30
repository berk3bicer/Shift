using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.Extensions.Configuration;
using Shift.API.Controllers;
using Shift.API.RateLimiting;
using Shift.Application.Features.Auth.Login;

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
        Assert.Equal(120, AuthRateLimitPolicies.InviteWindow().PermitLimit);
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
    private static async Task<bool> BlockedAsync(FailedLoginLimiter limiter, string ip, Exception? result, object? body = null)
    {
        var http = new DefaultHttpContext();
        http.Connection.RemoteIpAddress = System.Net.IPAddress.Parse(ip);
        var action = new ActionContext(http, new(), new());
        var executing = new ActionExecutingContext(action, [], new Dictionary<string, object?> { ["command"] = body }, new object());
        await new FailedLoginLimitFilter(limiter, new ConfigurationBuilder().Build()).OnActionExecutionAsync(executing,
            () => Task.FromResult(new ActionExecutedContext(action, [], new object()) { Exception = result }));
        if (executing.Result is not StatusCodeResult { StatusCode: 429 }) return false;
        Assert.InRange(int.Parse(http.Response.Headers.RetryAfter!), 1, (int)FailedLoginLimiter.AccountWindow.TotalSeconds);
        return true;
    }

    private static readonly UnauthorizedAccessException Wrong = new();
    private static LoginCommand Login(string email) => new(email, "x");

    [Fact]
    public async Task Eposta_Duzeltmede_Yanlis_Sifre_Denemesi_Sayilir()
    {
        var limiter = new FailedLoginLimiter(new Clock());
        var body = new Shift.Application.Features.Auth.FixEmail.FixMyEmailCommand("a@y.com", "x");
        for (var i = 0; i < FailedLoginLimiter.MaxAccountFailures; i++)
            Assert.False(await BlockedAsync(limiter, $"10.0.0.{i + 1}", new Shift.Application.Common.Exceptions.WrongPasswordException(), body));
        Assert.True(await BlockedAsync(limiter, "10.0.1.1", null, body));
    }

    // Adres değiştirerek tek hesabın şifresini deneyen de durur; kayıtlı olmayan e-posta aynı davranır.
    [Fact]
    public async Task Farkli_Aglardan_Tek_Hesaba_Tahmin_Sinirli()
    {
        var clock = new Clock();
        var limiter = new FailedLoginLimiter(clock);
        for (var i = 0; i < FailedLoginLimiter.MaxAccountFailures; i++)
            Assert.False(await BlockedAsync(limiter, $"198.51.100.{i}", Wrong, Login(i % 2 == 0 ? "sahip@x.com" : " Sahip@X.com ")));
        Assert.True(await BlockedAsync(limiter, "198.51.100.200", null, Login("sahip@x.com")));
        Assert.False(await BlockedAsync(limiter, "198.51.100.200", null, Login("baska@x.com")));                         // başka hesap
        Assert.False(await BlockedAsync(limiter, "198.51.100.200", null, new AdminController.LoginBody("sahip@x.com", "x"))); // yönetim girişi ayrı
        clock.Now += FailedLoginLimiter.AccountWindow;
        Assert.False(await BlockedAsync(limiter, "198.51.100.200", null, Login("sahip@x.com")));
    }

    // Biri bilerek yanlış şifre deneyip sahibi dışarıda bırakamaz: daha önce girdiği ağdan girer.
    [Fact]
    public async Task Hesap_Kilitliyken_Sahibi_Bildigi_Agdan_Girer()
    {
        var clock = new Clock();
        var limiter = new FailedLoginLimiter(clock);
        Assert.False(await BlockedAsync(limiter, "203.0.113.7", null, Login("sahip@x.com")));
        clock.Now += TimeSpan.FromDays(3);
        for (var i = 0; i < FailedLoginLimiter.MaxAccountFailures; i++)
            Assert.False(await BlockedAsync(limiter, $"198.51.100.{i}", Wrong, Login("sahip@x.com")));

        Assert.True(await BlockedAsync(limiter, "198.51.100.200", null, Login("sahip@x.com")));
        Assert.False(await BlockedAsync(limiter, "203.0.113.7", null, Login("sahip@x.com")));
        // Bilinen ağdan da sınırsız tahmin yok: ağ sınırı orada da geçerli.
        for (var i = 0; i < FailedLoginLimiter.MaxFailures; i++)
            Assert.False(await BlockedAsync(limiter, "203.0.113.7", Wrong, Login("sahip@x.com")));
        Assert.True(await BlockedAsync(limiter, "203.0.113.7", null, Login("sahip@x.com")));
    }

    [Fact]
    public async Task Yonetim_Girisinde_De_Hesap_Siniri_Var()
    {
        var limiter = new FailedLoginLimiter(new Clock());
        var body = new AdminController.LoginBody("yonetim@x.com", "x");
        for (var i = 0; i < FailedLoginLimiter.MaxAccountFailures; i++)
            Assert.False(await BlockedAsync(limiter, $"198.51.100.{i}", Wrong, body));
        Assert.True(await BlockedAsync(limiter, "198.51.100.200", null, body));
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
        Parallel.For(0, 200, i => { if (limiter.TryReserve("x", null, out _) is not null) Interlocked.Increment(ref reserved); });
        Assert.Equal(FailedLoginLimiter.MaxFailures, reserved);
    }

    [Fact]
    public void Giris_Ucu_Sinira_Bagli()
    {
        foreach (var login in new[] { typeof(AuthController).GetMethod(nameof(AuthController.Login))!, typeof(AdminController).GetMethod(nameof(AdminController.Login))! })
            Assert.Single(login.GetCustomAttributes(typeof(ServiceFilterAttribute<FailedLoginLimitFilter>), false));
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
