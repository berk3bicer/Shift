using System.Net;
using System.Security.Cryptography;
using System.Text;
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;

namespace Shift.API.RateLimiting;

// Oturum açmış birinin de sunucuyu yoramayacağı genel sınır. Panelin bir sayfası en çok 15 istek
// yapar; bu sınırlar kimsenin işini durdurmaz, betikle yapılan yüklemeyi keser.
public static class ApiFlood
{
    public const int PerMinute = 600;

    // Tek hesabın aynı anda çalışan istekleri. Fazlası sırada bekler: veritabanı bağlantıları sınırlıdır,
    // bir kişi hepsini tutarsa herkes için sistem durur.
    public const int AtOnce = 20;
    private const int Waiting = 100;

    public static PartitionedRateLimiter<HttpContext> Create(string? bffSecret) => PartitionedRateLimiter.CreateChained(
        PartitionedRateLimiter.Create<HttpContext, string>(http => Key(http, bffSecret) is { } key
            ? RateLimitPartition.GetFixedWindowLimiter(key, _ => new FixedWindowRateLimiterOptions
                { PermitLimit = PerMinute, Window = TimeSpan.FromMinutes(1), QueueLimit = 0 })
            : RateLimitPartition.GetNoLimiter("")),
        PartitionedRateLimiter.Create<HttpContext, string>(http => Key(http, bffSecret) is { } key
            ? RateLimitPartition.GetConcurrencyLimiter(key, _ => new ConcurrencyLimiterOptions
                { PermitLimit = AtOnce, QueueLimit = Waiting, QueueProcessingOrder = QueueProcessingOrder.OldestFirst })
            : RateLimitPartition.GetNoLimiter("")));

    // Anahtar oturumun kendisi (token çözülmez, uydurma token yalnız kendi sayacını doldurur), oturum yoksa ağ.
    // Panel sunucusunun kendi çağrıları (oturum yenileme) aynı makineden, kişi bilgisi olmadan gelir: sayılmaz.
    public static string? Key(HttpContext http, string? bffSecret)
    {
        var session = http.Request.Headers.Authorization.ToString();
        if (session.Length > 0) return "oturum|" + Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(session)));
        if (http.Connection.RemoteIpAddress is { } remote && IPAddress.IsLoopback(remote)
            && !http.Request.Headers.ContainsKey(ClientIpResolver.ClientIpHeader)) return null;
        return "ip|" + ClientIpResolver.Resolve(http, bffSecret);
    }
}

// Fotoğraf ve belge yükleme hakkı: bir hesap sunucunun diskini dolduramasın. Oturum doğrulandıktan sonra
// çalışır (süzgeç), sayaç işletme ve kişi başınadır.
public sealed class UploadLimitFilter : IAsyncActionFilter
{
    public const int PerPersonPerHour = 120;
    public const int PerBusinessPerDay = 1000;

    private readonly PartitionedRateLimiter<string> _person = Window(PerPersonPerHour, TimeSpan.FromHours(1));
    private readonly PartitionedRateLimiter<string> _business = Window(PerBusinessPerDay, TimeSpan.FromDays(1));

    private static PartitionedRateLimiter<string> Window(int limit, TimeSpan window)
        => PartitionedRateLimiter.Create<string, string>(key => RateLimitPartition.GetFixedWindowLimiter(key,
            _ => new FixedWindowRateLimiterOptions { PermitLimit = limit, Window = window, QueueLimit = 0 }));

    public async Task OnActionExecutionAsync(ActionExecutingContext context, ActionExecutionDelegate next)
    {
        var user = context.HttpContext.User;
        using var person = _person.AttemptAcquire(user.FindFirst("userId")?.Value ?? "");
        if (person.IsAcquired)
        {
            using var business = _business.AttemptAcquire(user.FindFirst("tenantId")?.Value ?? "");
            if (business.IsAcquired)
            {
                await next();
                return;
            }
        }
        context.Result = new ObjectResult(new ProblemDetails
        {
            Status = StatusCodes.Status429TooManyRequests, Title = "Çok fazla yükleme",
            Detail = "Kısa sürede çok fazla dosya yüklendi. Biraz sonra tekrar dene."
        }) { StatusCode = StatusCodes.Status429TooManyRequests };
    }
}

// Kart kodu deneme hakkı: kod kısa, betikle tahmin edilemesin. Sayaç işletme başınadır.
public sealed class CardCodeLimitFilter : IAsyncActionFilter
{
    public const int PerBusiness = 10;

    private readonly PartitionedRateLimiter<string> _business = PartitionedRateLimiter.Create<string, string>(key =>
        RateLimitPartition.GetFixedWindowLimiter(key, _ => new FixedWindowRateLimiterOptions
            { PermitLimit = PerBusiness, Window = TimeSpan.FromMinutes(15), QueueLimit = 0 }));

    public async Task OnActionExecutionAsync(ActionExecutingContext context, ActionExecutionDelegate next)
    {
        using var lease = _business.AttemptAcquire(context.HttpContext.User.FindFirst("tenantId")?.Value ?? "");
        if (lease.IsAcquired)
        {
            await next();
            return;
        }
        context.Result = new ObjectResult(new ProblemDetails
        {
            Status = StatusCodes.Status429TooManyRequests, Title = "Çok fazla deneme",
            Detail = "Kısa sürede çok fazla kod denendi. 15 dakika sonra tekrar dene."
        }) { StatusCode = StatusCodes.Status429TooManyRequests };
    }
}
