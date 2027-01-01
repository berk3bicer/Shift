using System.Security.Claims;
using Microsoft.AspNetCore.Mvc.Filters;
using Shift.API.RateLimiting;

namespace Shift.API;

// Yönetim ekranındaki girişler (başarılı ve başarısız) ve değiştiren her işlem sunucu günlüğüne yazılır.
// Gövde yazılmaz: şifre, kod ve not günlüğe düşmez.
public class AdminAuditFilter(ILogger<AdminAuditFilter> log, IConfiguration config) : IAsyncActionFilter
{
    public async Task OnActionExecutionAsync(ActionExecutingContext context, ActionExecutionDelegate next)
    {
        var executed = await next();
        var request = context.HttpContext.Request;
        if (HttpMethods.IsGet(request.Method)) return;
        log.LogWarning("Yönetim işlemi: {Method} {Path} {Outcome} (kişi: {Who}, adres: {Ip})",
            request.Method, request.Path.Value, executed.Exception is null ? "yapıldı" : "reddedildi",
            context.HttpContext.User.FindFirstValue(ClaimTypes.Email) ?? "giriş denemesi",
            ClientIpResolver.Resolve(context.HttpContext, config["Bff:SharedSecret"]));
    }
}
