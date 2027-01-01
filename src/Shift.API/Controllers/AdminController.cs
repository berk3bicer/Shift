using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Shift.API.RateLimiting;
using Shift.Application.Features.Admin;
using Shift.Infrastructure.Persistence;

namespace Shift.API.Controllers;

// Kurucunun yönetim ekranı. İşletme oturumu burada, yönetim oturumu işletme uçlarında geçmez.
[ApiController]
[Route("api/admin")]
[Authorize(AuthenticationSchemes = AdminAuth.Scheme)]
[ServiceFilter<AdminAuditFilter>]
public class AdminController : ControllerBase
{
    private readonly TenantAdminService _admin;
    private readonly TenantEraser _eraser;
    private readonly IConfiguration _config;

    public AdminController(TenantAdminService admin, TenantEraser eraser, IConfiguration config)
    {
        _admin = admin;
        _eraser = eraser;
        _config = config;
    }

    public record LoginBody(string? Email, string? Password, string? Code = null);
    public record DaysBody(int Days, string? Note);
    public record PaymentBody(int Months, decimal Amount, string? Note);
    public record NoteBody(string? Note);
    public record TalkBody(string? Text, DateOnly? CallBackOn);
    public record PhoneBody(string? Phone);
    public record DeleteBody(string? Name);
    public record SeenBody(List<Guid>? Ids);
    public record HandledBody(bool Handled);
    public record CardCodeBody(string? Code, int Days);
    public record UsedBody(bool Used);
    public record CardCodeNoteBody(string? Note);

    private string Me => User.FindFirstValue(ClaimTypes.Email)!;

    [AllowAnonymous]
    [EnableRateLimiting(AuthRateLimitPolicies.AuthLogin)]
    [ServiceFilter<FailedLoginLimitFilter>]
    [HttpPost("login")]
    public IActionResult Login([FromBody] LoginBody body)
        => AdminAuth.Login(_config, body.Email, body.Password, body.Code) is { } token
            ? Ok(new { token })
            : throw new UnauthorizedAccessException("E-posta, şifre ya da doğrulama kodu hatalı.");

    [HttpGet("tenants")]
    public async Task<IActionResult> Tenants(CancellationToken ct) => Ok(await _admin.ListAsync(ct));

    [HttpGet("tenants/{id:guid}/history")]
    public async Task<IActionResult> History(Guid id, CancellationToken ct) => Ok(await _admin.HistoryAsync(id, ct));

    [HttpGet("messages")]
    public async Task<IActionResult> Messages(CancellationToken ct) => Ok(await _admin.OpenMessagesAsync(ct));

    [HttpPost("messages/{id:guid}/handled")]
    public async Task<IActionResult> HandleMessage(Guid id, CancellationToken ct)
    {
        await _admin.HandleMessageAsync(id, ct);
        return NoContent();
    }

    [HttpGet("price-requests")]
    public async Task<IActionResult> PriceRequests(CancellationToken ct) => Ok(await _admin.PriceRequestsAsync(ct));

    [HttpPost("price-requests/{id:guid}/handled")]
    public async Task<IActionResult> HandlePriceRequest(Guid id, [FromBody] HandledBody body, CancellationToken ct)
    {
        await _admin.SetPriceRequestHandledAsync(id, body.Handled, ct);
        return NoContent();
    }

    [HttpPost("price-requests/{id:guid}/delete")]
    public async Task<IActionResult> DeletePriceRequest(Guid id, CancellationToken ct)
    {
        await _admin.DeletePriceRequestAsync(id, ct);
        return NoContent();
    }

    [HttpGet("card-codes")]
    public async Task<IActionResult> CardCodes(CancellationToken ct) => Ok(await _admin.CardCodesAsync(ct));

    [HttpPost("card-codes")]
    public async Task<IActionResult> AddCardCode([FromBody] CardCodeBody body, CancellationToken ct)
    {
        await _admin.AddCardCodeAsync(body.Code, body.Days, ct);
        return NoContent();
    }

    [HttpPost("card-codes/{id:guid}/used")]
    public async Task<IActionResult> SetCardCodeUsed(Guid id, [FromBody] UsedBody body, CancellationToken ct)
    {
        await _admin.SetCardCodeUsedAsync(id, body.Used, ct);
        return NoContent();
    }

    [HttpPost("card-codes/{id:guid}/note")]
    public async Task<IActionResult> SetCardCodeNote(Guid id, [FromBody] CardCodeNoteBody body, CancellationToken ct)
    {
        await _admin.SetCardCodeNoteAsync(id, body.Note, ct);
        return NoContent();
    }

    [HttpPost("card-codes/{id:guid}/delete")]
    public async Task<IActionResult> DeleteCardCode(Guid id, CancellationToken ct)
    {
        await _admin.DeleteCardCodeAsync(id, ct);
        return NoContent();
    }

    [HttpPost("card-codes/seen")]
    public async Task<IActionResult> CardCodesSeen([FromBody] SeenBody body, CancellationToken ct)
    {
        await _admin.MarkCardCodesSeenAsync(body.Ids, ct);
        return NoContent();
    }

    [HttpPost("tenants/{id:guid}/notes")]
    public async Task<IActionResult> AddNote(Guid id, [FromBody] TalkBody body, CancellationToken ct)
    {
        await _admin.AddNoteAsync(id, body.Text, body.CallBackOn, Me, ct);
        return NoContent();
    }

    [HttpPost("tenants/{id:guid}/phone")]
    public async Task<IActionResult> SetPhone(Guid id, [FromBody] PhoneBody body, CancellationToken ct)
    {
        await _admin.SetPhoneAsync(id, body.Phone, ct);
        return NoContent();
    }

    [HttpPost("tenants/{id:guid}/days")]
    public async Task<IActionResult> AddDays(Guid id, [FromBody] DaysBody body, CancellationToken ct)
    {
        await _admin.AddDaysAsync(id, body.Days, body.Note, Me, ct);
        return NoContent();
    }

    [HttpPost("tenants/{id:guid}/payment")]
    public async Task<IActionResult> Payment(Guid id, [FromBody] PaymentBody body, CancellationToken ct)
    {
        await _admin.MarkPaidAsync(id, body.Months, body.Amount, body.Note, Me, ct);
        return NoContent();
    }

    [HttpPost("tenants/{id:guid}/suspend")]
    public async Task<IActionResult> Suspend(Guid id, [FromBody] NoteBody body, CancellationToken ct)
    {
        await _admin.SetSuspendedAsync(id, true, body.Note, Me, ct);
        return NoContent();
    }

    [HttpPost("tenants/{id:guid}/resume")]
    public async Task<IActionResult> Resume(Guid id, [FromBody] NoteBody body, CancellationToken ct)
    {
        await _admin.SetSuspendedAsync(id, false, body.Note, Me, ct);
        return NoContent();
    }

    // Geri alınamaz: işletmenin bütün kayıtları ve fotoğrafları gider.
    [HttpPost("tenants/{id:guid}/delete")]
    public async Task<IActionResult> Delete(Guid id, [FromBody] DeleteBody body, CancellationToken ct)
    {
        await _eraser.DeleteAsync(id, body.Name, ct);
        return NoContent();
    }
}
