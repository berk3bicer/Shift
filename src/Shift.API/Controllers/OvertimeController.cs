using MediatR;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Shift.Application.Features.Overtime.Summary;
using Shift.Application.Features.Overtime.Approvals;
using Shift.Application.Features.Overtime.Close;
using Shift.Application.Features.Overtime.Mine;
using Shift.Application.Features.Overtime.Readiness;
using Shift.Application.Features.Overtime.Records.List;
using Shift.Application.Features.Overtime.Records.Get;
using Shift.Application.Features.Overtime.Records.Export;
using Shift.Application.Features.Overtime.Unlock;

namespace Shift.API.Controllers;

[ApiController]
[Route("api/overtime")]
[Authorize]
public class OvertimeController : ControllerBase
{
    private readonly IMediator _mediator;

    public OvertimeController(IMediator mediator)
    {
        _mediator = mediator;
    }

    // Bir personelin bir dönemdeki mesai özeti (saat bazlı, haftalık kırılımlı).
    // Owner + Manager erişebilir. Tarihler query string'den: ?from=2026-06-01&to=2026-06-30
    [HttpGet("summary")]
    [Authorize(Roles = Roles.Managers)]
    public async Task<IActionResult> Summary(
        [FromQuery] Guid userId,
        [FromQuery] DateOnly from,
        [FromQuery] DateOnly to,
        CancellationToken ct)
    {
        var result = await _mediator.Send(
            new GetOvertimeSummaryQuery(userId, from, to), ct);
        return Ok(result);
    }

    // Ay sonu hazırlığı: kapatmadan önce ne eksik. ?month=2026-12-01
    [HttpGet("readiness")]
    [Authorize(Roles = Roles.Managers)]
    public async Task<IActionResult> Readiness([FromQuery] DateOnly month, CancellationToken ct)
        => Ok(await _mediator.Send(new MonthReadinessQuery(month), ct));

    // Kendi ayım: saatler ve (işletme açıksa) tahmini kazanç. Kimlik token'dan. ?month=2026-12-01
    [HttpGet("mine")]
    [Authorize(Roles = Roles.Team)]
    public async Task<IActionResult> Mine([FromQuery] DateOnly? month, CancellationToken ct)
        => Ok(await _mediator.Send(new MyHoursQuery(month), ct));

    // Personel kazancını görsün mü: herkes aynı ayara bağlı, yalnız sahip değiştirir.
    [HttpGet("pay-visibility")]
    [Authorize(Roles = Roles.Leads)]
    public async Task<IActionResult> PayVisibility(CancellationToken ct)
        => Ok(await _mediator.Send(new GetPayVisibilityQuery(), ct));

    [HttpPut("pay-visibility")]
    [Authorize(Roles = Roles.Owner)]
    public async Task<IActionResult> UpdatePayVisibility([FromBody] UpdatePayVisibilityCommand command, CancellationToken ct)
    {
        await _mediator.Send(command, ct);
        return NoContent();
    }

    // Bir personelin bir dönemini KAPATIR (mesaiyi dondurur, bordroya hazır).
    // Sadece Owner — kapanış geri alınması zor bir işlem, en yüksek yetki.
    // Body: { "userId": "...", "from": "2026-06-01", "to": "2026-06-30" }
    [HttpPost("close")]
    [Authorize(Roles = "Owner")]
    public async Task<IActionResult> Close(
        [FromBody] CloseOvertimePeriodCommand command,
        CancellationToken ct)
    {
        var recordId = await _mediator.Send(command, ct);
        return Ok(new { recordId });
    }

    // Kapanmış mesai kayıtlarını listeler (özet, haftalık kırılım YOK).
    // Owner + Manager. Tüm filtreler opsiyonel: ?userId=&from=&to=
    [HttpGet("records")]
    [Authorize(Roles = Roles.Managers)]
    public async Task<IActionResult> ListRecords(
        [FromQuery] Guid? userId,
        [FromQuery] DateOnly? from,
        [FromQuery] DateOnly? to,
        CancellationToken ct)
    {
        var result = await _mediator.Send(
            new ListOvertimeRecordsQuery(userId, from, to), ct);
        return Ok(result);
    }

    // Kapanmış mesai kayıtlarını CSV dosyası olarak indirir (bordro için).
    // Owner + Manager. Filtreler ListRecords ile aynı: ?userId=&from=&to=
    // Fark: JSON değil, indirilebilir CSV döner. Sadece kilitli kayıtlar.
    [HttpGet("records/export")]
    [Authorize(Roles = Roles.Managers)]
    public async Task<IActionResult> ExportRecords(
        [FromQuery] Guid? userId,
        [FromQuery] DateOnly? from,
        [FromQuery] DateOnly? to,
        CancellationToken ct)
    {
        var result = await _mediator.Send(
            new ExportOvertimeRecordsQuery(userId, from, to), ct);
        return File(result.Content, "text/csv", result.FileName);
    }

    // Tek bir kapanmış mesai kaydının tam detayı (haftalık kırılım dahil).
    // Owner + Manager. Bulunamazsa 404.
    [HttpGet("records/{id:guid}")]
    [Authorize(Roles = Roles.Managers)]
    public async Task<IActionResult> GetRecord(Guid id, CancellationToken ct)
    {
        var result = await _mediator.Send(new GetOvertimeRecordQuery(id), ct);
        return result is null ? NotFound() : Ok(result);
    }

    // Kilitli bir mesai kaydının kilidini açar (düzeltme için). Kayıt silinmez.
    // Sadece Owner — kapanış kadar kritik bir işlem (bordro etkiler).
    [HttpPost("records/{id:guid}/unlock")]
    [Authorize(Roles = "Owner")]
    public async Task<IActionResult> UnlockRecord(Guid id, CancellationToken ct)
    {
        await _mediator.Send(new UnlockOvertimeRecordCommand(id), ct);
        return NoContent();
    }

    // Haftalık fazla mesai onayı (ayar açıksa dönem kapanışının şartı). Onayla veya kaldır.
    [HttpPut("approvals")]
    [Authorize(Roles = Roles.Managers)]
    public async Task<IActionResult> SetApproval([FromBody] ApprovalBody body, CancellationToken ct)
    {
        await _mediator.Send(new SetOvertimeApprovalCommand(body.UserId, body.WeekStart, body.Approved, User.IsInRole("Owner")), ct);
        return NoContent();
    }

    public record ApprovalBody(Guid UserId, DateOnly WeekStart, bool Approved);
}
