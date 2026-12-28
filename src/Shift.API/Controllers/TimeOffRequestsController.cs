using MediatR;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Shift.Application.Features.TimeOff.Approved;
using Shift.Application.Features.TimeOff.Balance;
using Shift.Domain.Entities;
using Shift.Application.Features.TimeOff.Cancel;
using Shift.Application.Features.TimeOff.Create;
using Shift.Application.Features.TimeOff.Decide;
using Shift.Application.Features.TimeOff.List;
using Shift.Application.Features.TimeOff.Mine;
using Shift.Application.Features.TimeOff.Pending;

namespace Shift.API.Controllers;

[ApiController]
[Route("api/[controller]")]
[Authorize]
public class TimeOffRequestsController : ControllerBase
{
    private readonly IMediator _mediator;

    public TimeOffRequestsController(IMediator mediator)
    {
        _mediator = mediator;
    }

    // İzin talebi oluşturma: HERKES kendi adına açabilir (Staff dahil).
    // UserId token'dan geldiği için ekstra rol kısıtı koymuyoruz.
    [HttpPost]
    public async Task<IActionResult> Create([FromBody] CreateTimeOffCommand command)
    {
        var result = await _mediator.Send(command);
        return Ok(result);
    }

    // Gün sayısı ve bakiye önizlemesi: personel kendisi için (userId boş), yönetici ekibi için.
    [HttpGet("preview")]
    public async Task<IActionResult> Preview([FromQuery] Guid? userId, [FromQuery] DateOnly startDate, [FromQuery] DateOnly endDate,
        [FromQuery] TimeOffType type, [FromQuery] Guid? exceptId)
        => Ok(await _mediator.Send(new TimeOffPreviewQuery(userId, startDate, endDate, type, exceptId)));

    // Yönetici personel adına izin işler (doğrudan onaylı).
    [Authorize(Roles = Roles.Managers)]
    [HttpPost("record")]
    public async Task<IActionResult> Record([FromBody] RecordTimeOffCommand command)
        => Ok(new { timeOffRequestId = await _mediator.Send(command) });

    // Personelin KENDİ talepleri (UserId token'dan). Login olan herkes.
    [HttpGet("mine")]
    public async Task<IActionResult> Mine()
    {
        var result = await _mediator.Send(new MyTimeOffQuery());
        return Ok(result);
    }

    // Onay kuyruğu: tüm bekleyen talepler. Sadece yönetici/sahip.
    [Authorize(Roles = Roles.Managers)]
    [HttpGet("pending")]
    public async Task<IActionResult> Pending()
    {
        var result = await _mediator.Send(new PendingTimeOffQuery());
        return Ok(result);
    }

    // Bu günlere denk gelen onaylı izinler: kim yok. Sadece yönetici/sahip.
    [Authorize(Roles = Roles.Managers)]
    [HttpGet("approved")]
    public async Task<IActionResult> Approved([FromQuery] DateOnly from, [FromQuery] DateOnly to, [FromQuery] bool withClosed = false)
        => Ok(await _mediator.Send(new ApprovedTimeOffQuery(from, to, withClosed)));

    // Belirli bir personelin talepleri: yönetici akışı.
    [Authorize(Roles = Roles.Managers)]
    [HttpGet]
    public async Task<IActionResult> List([FromQuery] Guid userId)
    {
        var result = await _mediator.Send(new ListTimeOffQuery(userId));
        return Ok(result);
    }

    // Onaylama: yalnızca yönetici/sahip. URL'deki id otorite.
    [Authorize(Roles = Roles.Managers)]
    [HttpPost("{id}/approve")]
    public async Task<IActionResult> Approve(Guid id, [FromBody] DecideTimeOffBody? body)
    {
        var command = new DecideTimeOffCommand(id, TimeOffDecision.Approve, body?.DecisionNote, body?.Days);
        var result = await _mediator.Send(command);
        return Ok(result);
    }

    // Reddetme: yalnızca yönetici/sahip. URL'deki id otorite.
    [Authorize(Roles = Roles.Managers)]
    [HttpPost("{id}/reject")]
    public async Task<IActionResult> Reject(Guid id, [FromBody] DecideTimeOffBody? body)
    {
        var command = new DecideTimeOffCommand(id, TimeOffDecision.Reject, body?.DecisionNote);
        var result = await _mediator.Send(command);
        return Ok(result);
    }

    // Kişi bekleyen talebini geri çeker (kendisininki olduğunu handler doğrular).
    [HttpPost("mine/{id:guid}/withdraw")]
    public async Task<IActionResult> Withdraw(Guid id)
    {
        await _mediator.Send(new WithdrawTimeOffCommand(id));
        return NoContent();
    }

    // Onaylanmış izni iptal etme: yalnızca yönetici/sahip.
    [Authorize(Roles = Roles.Managers)]
    [HttpPost("{id:guid}/cancel")]
    public async Task<IActionResult> Cancel(Guid id)
    {
        await _mediator.Send(new CancelTimeOffCommand(id));
        return NoContent();
    }
}

// approve/reject body'si sadece opsiyonel not taşır.
public record DecideTimeOffBody(string? DecisionNote, decimal? Days = null);