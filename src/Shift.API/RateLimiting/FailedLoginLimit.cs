using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;

namespace Shift.API.RateLimiting;

// Girişte yalnız HATALI denemeler sayılır (IP başına 5 dakikada 10). Bir kafenin ekibi aynı Wi-Fi'dan
// tek IP ile girer; doğru şifreyle girenler sayılsaydı kalabalık ekip birbirini kapıda bırakırdı.
// Hak denemeden ÖNCE ayrılır, giriş başarılıysa geri verilir: aynı anda gönderilen yüzlerce tahmin de sınıra takılır.
// Başarılı giriş sayacı sıfırlamaz, yoksa saldırgan araya kendi hesabını sokup sınırı aşardı.
public class FailedLoginLimiter(TimeProvider time)
{
    public const int MaxFailures = 10;
    public static readonly TimeSpan Window = TimeSpan.FromMinutes(5);

    private sealed class Counter(DateTimeOffset start) { public readonly DateTimeOffset Start = start; public int Count; }
    private readonly Dictionary<string, Counter> _counters = [];

    // Hak kaldıysa ayırır ve geri verme işlemini döner; kalmadıysa null.
    public Action? TryReserve(string client)
    {
        lock (_counters)
        {
            var now = time.GetUtcNow();
            if (!_counters.TryGetValue(client, out var c) || now - c.Start >= Window)
            {
                if (_counters.Count > 1000) // süresi dolanlar bellekte birikmesin
                    foreach (var old in _counters.Where(x => now - x.Value.Start >= Window).Select(x => x.Key).ToList())
                        _counters.Remove(old);
                _counters[client] = c = new Counter(now);
            }
            if (c.Count >= MaxFailures) return null;
            c.Count++;
            return () => { lock (_counters) c.Count--; };
        }
    }
}

public class FailedLoginLimitFilter(FailedLoginLimiter limiter, IConfiguration config) : IAsyncActionFilter
{
    public async Task OnActionExecutionAsync(ActionExecutingContext context, ActionExecutionDelegate next)
    {
        var release = limiter.TryReserve(ClientIpResolver.Resolve(context.HttpContext, config["Bff:SharedSecret"]));
        if (release is null)
        {
            context.Result = new StatusCodeResult(StatusCodes.Status429TooManyRequests);
            return;
        }
        // Şifre yanlışsa sayılır; doğru giriş, eksik form ve sunucu hatası sayılmaz.
        if ((await next()).Exception is not UnauthorizedAccessException) release();
    }
}
