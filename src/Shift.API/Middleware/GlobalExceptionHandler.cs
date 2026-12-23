using FluentValidation;
using Microsoft.AspNetCore.Diagnostics;
using Microsoft.AspNetCore.Mvc;
using Npgsql;
using Shift.Application.Common.Exceptions;

namespace Shift.API.Middleware;

public class GlobalExceptionHandler : IExceptionHandler
{
    private readonly ILogger<GlobalExceptionHandler> _log;

    public GlobalExceptionHandler(ILogger<GlobalExceptionHandler> log) => _log = log;

    public async ValueTask<bool> TryHandleAsync(
        HttpContext context,
        Exception exception,
        CancellationToken ct)
    {
        var (status, title, detail) = Describe(exception);

        // .NET 10, IExceptionHandler'ın karşıladığı hataları kendisi günlüğe yazmaz.
        if (status == StatusCodes.Status500InternalServerError)
            _log.LogError(exception, "Beklenmeyen hata: {Method} {Path}", context.Request.Method, context.Request.Path);

        var problem = new ProblemDetails
        {
            Status = status,
            Title = title,
            Detail = detail
        };

        // Validation hatalarında tek tek mesajları ekle
        if (exception is ValidationException vex)
        {
            problem.Extensions["errors"] = vex.Errors
                .Select(e => e.ErrorMessage)
                .ToArray();
        }

        context.Response.StatusCode = status;
        await context.Response.WriteAsJsonAsync(problem, ct);
        return true; // hata işlendi
    }

    public static (int Status, string Title, string Detail) Describe(Exception exception)
    {
        // Aynı anda gelen iki istek: DB'nin son güvencesi (benzersizlik) ya da kilit bekleme süresi.
        if ((exception as PostgresException ?? exception.InnerException as PostgresException) is
            { SqlState: PostgresErrorCodes.UniqueViolation or PostgresErrorCodes.LockNotAvailable })
            return (StatusCodes.Status409Conflict, "Çakışma",
                "Bu işlem az önce yapılmış ya da aynı anda başka biri değiştiriyor. Sayfayı yenileyip tekrar deneyin.");

        return exception switch
        {
            // vex.Message "Validation failed: -- Alan: …" biçimindedir; ekrana yalnız yazdığımız cümleler gider.
            ValidationException vex => (StatusCodes.Status400BadRequest, "Doğrulama hatası",
                vex.Errors.Any() ? string.Join(" ", vex.Errors.Select(e => e.ErrorMessage).Distinct()) : vex.Message),
            UnauthorizedAccessException => (StatusCodes.Status401Unauthorized, "Yetkisiz", exception.Message),
            SubscriptionInactiveException => (StatusCodes.Status402PaymentRequired, "Abonelik gerekli", exception.Message),
            ForbiddenAccessException => (StatusCodes.Status403Forbidden, "Yetkisiz erişim", exception.Message),
            InvalidOperationException => (StatusCodes.Status400BadRequest, "Geçersiz işlem", exception.Message),
            BadHttpRequestException { StatusCode: StatusCodes.Status413PayloadTooLarge } =>
                (StatusCodes.Status413PayloadTooLarge, "Dosya çok büyük", "Fotoğraf en çok 15 MB olabilir."),
            KeyNotFoundException => (StatusCodes.Status404NotFound, "Bulunamadı", exception.Message),
            // İç hata metni (SQL, dosya yolu) kullanıcıya gösterilmez; günlükte durur.
            _ => (StatusCodes.Status500InternalServerError, "Sunucu hatası", "Beklenmeyen bir hata oluştu. Biraz sonra tekrar deneyin.")
        };
    }
}
