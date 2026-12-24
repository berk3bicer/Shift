using MediatR;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Shift.Application.Features.TimeClocks.Add;
using Shift.Application.Features.TimeClocks.Approve;
using Shift.Application.Features.TimeClocks.ClockIn;
using Shift.Application.Features.TimeClocks.ClockOut;
using Shift.Application.Features.TimeClocks.Correct;
using Shift.Application.Features.TimeClocks.Decide;
using Shift.Application.Features.TimeClocks.List;
using Shift.Application.Features.TimeClocks.Qr;
using Shift.Application.Features.TimeClocks.Scan;

namespace Shift.API.Controllers;

[ApiController]
[Route("api/[controller]")]
[Authorize]
public class TimeClocksController : ControllerBase
{
    private readonly IMediator _mediator;

    public TimeClocksController(IMediator mediator)
    {
        _mediator = mediator;
    }

    // Giriş yapma: login olan herkes (Staff dahil). Kim olduğu token'dan gelir.
    [HttpPost("clock-in")]
    public async Task<IActionResult> ClockIn([FromBody] ClockInCommand command)
    {
        var result = await _mediator.Send(command);
        return Ok(result);
    }

    // Çıkış yapma: login olan herkes. Açık kayıt otomatik bulunur, parametre yok.
    [HttpPost("clock-out")]
    public async Task<IActionResult> ClockOut([FromBody] ClockOutCommand? command)
    {
        var result = await _mediator.Send(command ?? new ClockOutCommand());
        return Ok(result);
    }

    // Kendi puantaj geçmişim: login olan herkes (token'dan kimlik).
    [HttpGet("mine")]
    public async Task<IActionResult> Mine(
        [FromQuery] DateTime? from, [FromQuery] DateTime? to, [FromQuery] bool withOpen = false)
    {
        var result = await _mediator.Send(
            new ListTimeClocksQuery(Mine: true, BranchId: null, From: from, To: to, WithOpen: withOpen));
        return Ok(result);
    }

    // Bir şubenin tüm puantajı: yalnızca yönetici/sahip.
    [Authorize(Roles = Roles.Leads)]
    [HttpGet]
    public async Task<IActionResult> List(
        [FromQuery] Guid branchId,
        [FromQuery] DateTime? from,
        [FromQuery] DateTime? to,
        [FromQuery] bool withOpen = false,
        [FromQuery] bool withRejected = false,
        [FromQuery] bool pending = false)
    {
        var result = await _mediator.Send(
            new ListTimeClocksQuery(Mine: false, BranchId: branchId, From: from, To: to, WithOpen: withOpen, WithRejected: withRejected, PendingOnly: pending));
        return Ok(result);
    }

    // QR okutma: açık kayıt varsa çıkış, yoksa giriş. Kim olduğu token'dan gelir.
    [HttpPost("scan")]
    public async Task<IActionResult> Scan([FromBody] ScanClockCommand command)
    {
        var result = await _mediator.Send(command);
        return Ok(result);
    }

    // Giriş-çıkış yalnız QR ile mi: login olan herkes.
    [HttpGet("rule")]
    public async Task<IActionResult> Rule() => Ok(await _mediator.Send(new ClockRuleQuery()));

    // Şubenin şu anki dönen QR kodu (ekranda gösterilir, ~20 sn'de yenilenir).
    [Authorize(Roles = Roles.Leads)]
    [HttpGet("qr")]
    public async Task<IActionResult> Qr([FromQuery] Guid branchId)
    {
        var result = await _mediator.Send(new GetClockQrQuery(branchId));
        return Ok(result);
    }

    // Geç giriş / erken çıkışı onayla (bordroda kesinti olmasın).
    [Authorize(Roles = Roles.Managers)]
    [HttpPatch("{id:guid}/approval")]
    public async Task<IActionResult> Approve(Guid id, [FromBody] ApproveBody body)
    {
        await _mediator.Send(new ApproveTimeClockCommand(id, body.LateApproved, body.EarlyLeaveApproved, User.IsInRole("Owner")));
        return NoContent();
    }

    // Yönetici düzeltmesi: unutulan çıkış / yanlış saat (neden zorunlu, orijinal saklanır).
    [Authorize(Roles = Roles.Managers)]
    [HttpPatch("{id:guid}/correction")]
    public async Task<IActionResult> Correct(Guid id, [FromBody] CorrectBody body)
    {
        await _mediator.Send(new CorrectTimeClockCommand(id, body.CheckInTime, body.CheckOutTime, body.Note, User.IsInRole("Owner")));
        return NoContent();
    }

    // Kod okutulmadan yapılan giriş/çıkışa ve geç çıkışa karar (ret için neden zorunlu).
    [Authorize(Roles = Roles.Managers)]
    [HttpPatch("{id:guid}/request")]
    public async Task<IActionResult> Decide(Guid id, [FromBody] DecideBody body)
    {
        await _mediator.Send(new DecideClockRequestCommand(id, body.Approve, body.Note, body.Change));
        return NoContent();
    }

    // Hiç yazılmamış girişi yönetici ekler (neden zorunlu).
    [Authorize(Roles = Roles.Managers)]
    [HttpPost]
    public async Task<IActionResult> Add([FromBody] AddTimeClockCommand command)
        => Ok(new { id = await _mediator.Send(command) });

    public record DecideBody(bool Approve, string? Note, bool Change = false);

    public record CorrectBody(DateTime CheckInTime, DateTime? CheckOutTime, string Note);

    public record ApproveBody(bool LateApproved, bool EarlyLeaveApproved);
}
