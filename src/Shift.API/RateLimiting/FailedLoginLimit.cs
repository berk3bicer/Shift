using System.Security.Cryptography;
using System.Text;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;
using Shift.API.Controllers;
using Shift.Application.Common.Exceptions;
using Shift.Application.Common.Services;
using Shift.Application.Features.Auth.ChangePassword;
using Shift.Application.Features.Auth.FixEmail;
using Shift.Application.Features.Auth.Login;

namespace Shift.API.RateLimiting;

// Girişte yalnız HATALI denemeler sayılır. İki sınır birlikte çalışır:
//   • ağ (IP) başına 5 dakikada 10. Bir kafenin ekibi aynı Wi-Fi'dan tek IP ile girer; doğru şifreyle
//     girenler sayılsaydı kalabalık ekip birbirini kapıda bırakırdı.
//   • hesap başına 15 dakikada 20. Adres değiştirerek tek hesabın şifresini deneyeni durdurur.
//     Hesaba daha önce girilmiş ağ bu sınırdan muaftır: biri bilerek yanlış şifre deneyip
//     sahibini dışarıda bırakamasın. (Liste bellektedir, sunucu yeniden başlayınca boşalır.)
// Hak denemeden ÖNCE ayrılır, giriş başarılıysa geri verilir: aynı anda gönderilen yüzlerce tahmin de sınıra takılır.
// Başarılı giriş sayacı sıfırlamaz, yoksa saldırgan araya kendi hesabını sokup sınırı aşardı.
public class FailedLoginLimiter(TimeProvider time)
{
    public const int MaxFailures = 10;
    public static readonly TimeSpan Window = TimeSpan.FromMinutes(5);
    public const int MaxAccountFailures = 20;
    public static readonly TimeSpan AccountWindow = TimeSpan.FromMinutes(15);
    public static readonly TimeSpan KnownFor = TimeSpan.FromDays(30);

    private sealed class Counter(DateTimeOffset end) { public readonly DateTimeOffset End = end; public int Count; }
    private readonly Dictionary<string, Counter> _counters = [];
    private readonly Dictionary<(string Account, string Client), DateTimeOffset> _known = [];

    // Hak kaldıysa ayırır ve geri verme işlemini döner; kalmadıysa null ve ne kadar bekleneceği.
    public Action? TryReserve(string client, string? account, out TimeSpan wait)
    {
        lock (_counters)
        {
            var now = time.GetUtcNow();
            var network = Find("ip|" + client, Window, now);
            wait = network.End - now;
            if (network.Count >= MaxFailures) return null;

            var known = account is null || (_known.TryGetValue((account, client), out var last) && now - last < KnownFor);
            var target = known ? null : Find("hesap|" + account, AccountWindow, now);
            if (target?.Count >= MaxAccountFailures)
            {
                wait = target.End - now;
                return null;
            }

            network.Count++;
            if (target is not null) target.Count++;
            return () =>
            {
                lock (_counters)
                {
                    network.Count--;
                    if (target is not null) target.Count--;
                }
            };
        }
    }

    // Doğru şifreyle girildi: bu ağ artık hesabın bilinen ağıdır.
    public void Remember(string client, string account)
    {
        lock (_counters)
        {
            var now = time.GetUtcNow();
            if (_known.Count > 10_000)
                foreach (var old in _known.Where(x => now - x.Value >= KnownFor).Select(x => x.Key).ToList())
                    _known.Remove(old);
            _known[(account, client)] = now;
        }
    }

    private Counter Find(string key, TimeSpan window, DateTimeOffset now)
    {
        if (_counters.TryGetValue(key, out var c) && now < c.End) return c;
        if (_counters.Count > 1000) // süresi dolanlar bellekte birikmesin
            foreach (var old in _counters.Where(x => now >= x.Value.End).Select(x => x.Key).ToList())
                _counters.Remove(old);
        return _counters[key] = new Counter(now + window);
    }
}

public class FailedLoginLimitFilter(FailedLoginLimiter limiter, IConfiguration config) : IAsyncActionFilter
{
    public async Task OnActionExecutionAsync(ActionExecutingContext context, ActionExecutionDelegate next)
    {
        var client = ClientIpResolver.Resolve(context.HttpContext, config["Bff:SharedSecret"]);
        var account = Account(context.ActionArguments.Values, context.HttpContext.User?.FindFirst("userId")?.Value);
        var release = limiter.TryReserve(client, account, out var wait);
        if (release is null)
        {
            context.HttpContext.Response.Headers.RetryAfter = ((int)Math.Ceiling(wait.TotalSeconds)).ToString();
            context.Result = new StatusCodeResult(StatusCodes.Status429TooManyRequests);
            return;
        }
        // Şifre yanlışsa sayılır; doğru giriş, eksik form ve sunucu hatası sayılmaz.
        var error = (await next()).Exception;
        if (error is UnauthorizedAccessException or WrongPasswordException) return;
        release();
        if (error is null && account is not null) limiter.Remember(client, account);
    }

    // Kayıtlı olmayan e-posta da aynı biçimde sayılır; sınır, e-postanın kayıtlı olup olmadığını söylemez.
    // Adres bellekte açık durmaz ve uzun metin yer kaplamaz diye özeti tutulur. İki giriş ve oturum içi şifre sorusu ayrı sayılır.
    private static string? Account(IEnumerable<object?> arguments, string? userId)
    {
        var name = arguments.Select(a => a switch
        {
            LoginCommand login => "isletme|" + EmailText.Clean(login.Email ?? ""),
            FixMyEmailCommand or ChangePasswordCommand => "oturum|" + userId,
            AdminController.LoginBody admin => "yonetim|" + EmailText.Clean(admin.Email ?? ""),
            _ => null
        }).FirstOrDefault(x => x is not null);
        return name is null ? null : Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(name)));
    }
}
