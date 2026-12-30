using MediatR;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Shift.Application.Features.TimeClocks.Add;
using Shift.Application.Features.TimeClocks.Approve;
using Shift.Application.Features.TimeClocks.Breaks;
using Shift.Application.Features.TimeClocks.ClockIn;
using Shift.Application.Features.TimeClocks.ClockOut;
using Shift.Application.Features.TimeClocks.Correct;
using Shift.Application.Features.TimeClocks.Decide;
using Shift.Application.Features.TimeClocks.History;
using Shift.Application.Features.TimeClocks.List;
using Shift.Application.Features.TimeClocks.Offline;
using Shift.Application.Features.TimeClocks.Qr;
using Shift.Application.Features.TimeClocks.Scan;
using Shift.Domain.Entities;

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

    // İnternet yokken telefonda bekletilen giriş ya da çıkış: login olan herkes, kendi kaydı; onaya düşer.
    [HttpPost("offline")]
    public async Task<IActionResult> Offline([FromBody] OfflineClockCommand command) => Ok(await _mediator.Send(command));

    // Giriş-çıkış yalnız QR ile mi: login olan herkes.
    [HttpGet("rule")]
    public async Task<IActionResult> Rule() => Ok(await _mediator.Send(new ClockRuleQuery()));

    // Giriş-çıkış yöntemi ve mola kaydı: sahip ya da "giriş-çıkış ayarı" izni olan rol.
    [Authorize(Roles = Roles.Managers)]
    [HttpPut("rule")]
    public async Task<IActionResult> SetRule([FromBody] UpdateClockModeCommand command)
    {
        await _mediator.Send(command);
        return NoContent();
    }

    // Mola türleri: listenin son hâli.
    [Authorize(Roles = Roles.Managers)]
    [HttpPut("break-types")]
    public async Task<IActionResult> SetBreakTypes([FromBody] SaveBreakTypesCommand command)
    {
        await _mediator.Send(command);
        return NoContent();
    }

    // Molaya çık / moladan dön / bekleyen isteği geri al: herkes, kendi kaydı.
    [HttpPost("breaks/start")]
    public async Task<IActionResult> StartBreak([FromBody] BreakBody body)
        => Ok(await _mediator.Send(new StartBreakCommand(body.Method, body.Note, body.BreakTypeId)));

    [HttpPost("breaks/end")]
    public async Task<IActionResult> EndBreak([FromBody] BreakBody body)
        => Ok(await _mediator.Send(new EndBreakCommand(body.Method, body.Note)));

    [HttpDelete("breaks/request")]
    public async Task<IActionResult> CancelBreakRequest()
    {
        await _mediator.Send(new CancelBreakRequestCommand());
        return NoContent();
    }

    // Mola isteğine ya da moladan dönüşe karar.
    [Authorize(Roles = Roles.Managers)]
    [HttpPatch("breaks/{id:guid}/request")]
    public async Task<IActionResult> DecideBreak(Guid id, [FromBody] DecideBreakBody body)
    {
        await _mediator.Send(new DecideClockBreakCommand(id, body.Approve, body.Note, body.Deduct));
        return NoContent();
    }

    // Yönetici: molayı elle ekle / düzelt / sil (neden zorunlu).
    [Authorize(Roles = Roles.Managers)]
    [HttpPost("{id:guid}/breaks")]
    public async Task<IActionResult> AddBreak(Guid id, [FromBody] SaveBreakBody body)
        => Ok(new { id = await _mediator.Send(new SaveClockBreakCommand(id, null, body.StartTime, body.EndTime, body.Note, User.IsInRole("Owner"), body.BreakTypeId, body.Deduct)) });

    [Authorize(Roles = Roles.Managers)]
    [HttpPut("breaks/{id:guid}")]
    public async Task<IActionResult> EditBreak(Guid id, [FromBody] SaveBreakBody body)
    {
        await _mediator.Send(new SaveClockBreakCommand(null, id, body.StartTime, body.EndTime, body.Note, User.IsInRole("Owner"), body.BreakTypeId, body.Deduct));
        return NoContent();
    }

    [Authorize(Roles = Roles.Managers)]
    [HttpDelete("breaks/{id:guid}")]
    public async Task<IActionResult> DeleteBreak(Guid id, [FromBody] DeleteBreakBody body)
    {
        await _mediator.Send(new DeleteClockBreakCommand(id, body.Note, User.IsInRole("Owner")));
        return NoContent();
    }

    public record BreakBody(ClockMethod Method, string? Note = null, Guid? BreakTypeId = null);

    public record DecideBreakBody(bool Approve, string? Note = null, bool? Deduct = null);

    public record SaveBreakBody(DateTime StartTime, DateTime? EndTime, string Note, Guid? BreakTypeId = null, bool? Deduct = null);

    public record DeleteBreakBody(string Note);

    // Şubenin şu anki dönen QR kodu (ekranda gösterilir, ~10 sn'de yenilenir).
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
        await _mediator.Send(new DecideClockRequestCommand(id, body.Approve, body.Note, body.Change, body.Deduct));
        return NoContent();
    }

    // Kaydın geçmişi: kim, ne zaman, neyi değiştirdi.
    [Authorize(Roles = Roles.Managers)]
    [HttpGet("{id:guid}/history")]
    public async Task<IActionResult> History(Guid id) => Ok(await _mediator.Send(new ClockHistoryQuery(id)));

    // Hiç yazılmamış girişi yönetici ekler (neden zorunlu).
    [Authorize(Roles = Roles.Managers)]
    [HttpPost]
    public async Task<IActionResult> Add([FromBody] AddTimeClockCommand command)
        => Ok(new { id = await _mediator.Send(command) });

    public record DecideBody(bool Approve, string? Note, bool Change = false, bool? Deduct = null);

    public record CorrectBody(DateTime CheckInTime, DateTime? CheckOutTime, string Note);

    public record ApproveBody(bool LateApproved, bool EarlyLeaveApproved);
}
