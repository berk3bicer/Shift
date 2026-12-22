using MediatR;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Shift.Application.Features.Availabilities.Create;
using Shift.Application.Features.Availabilities.Decide;
using Shift.Application.Features.Availabilities.Delete;
using Shift.Application.Features.Availabilities.List;
using Shift.Application.Features.Availabilities.Mine;
using Shift.Application.Features.Availabilities.Pending;
using Shift.Application.Features.Availabilities.Request;
using Shift.Application.Features.Availabilities.Withdraw;

namespace Shift.API.Controllers;

[ApiController]
[Route("api/[controller]")]
[Authorize]
public class AvailabilitiesController : ControllerBase
{
    private readonly IMediator _mediator;

    public AvailabilitiesController(IMediator mediator)
    {
        _mediator = mediator;
    }

    // Personelin kendi kayıtları (bekleyen ve reddedilen dahil). Kimlik token'dan.
    [HttpGet("mine")]
    public async Task<IActionResult> Mine(CancellationToken ct)
        => Ok(await _mediator.Send(new MyAvailabilitiesQuery(), ct));

    // Personel müsait olmadığı saatleri bildirir; yönetici onayına düşer.
    [HttpPost("request")]
    public async Task<IActionResult> RequestOwn([FromBody] RequestAvailabilityCommand command, CancellationToken ct)
        => Ok(await _mediator.Send(command, ct));

    // Personel bekleyen/reddedilen talebini kaldırır.
    [HttpDelete("mine/{id}")]
    public async Task<IActionResult> Withdraw(Guid id, CancellationToken ct)
    {
        await _mediator.Send(new WithdrawAvailabilityCommand(id), ct);
        return NoContent();
    }

    // Onay kuyruğu ve karar: yönetici/sahip.
    [Authorize(Roles = Roles.Managers)]
    [HttpGet("pending")]
    public async Task<IActionResult> Pending(CancellationToken ct)
        => Ok(await _mediator.Send(new PendingAvailabilitiesQuery(), ct));

    [Authorize(Roles = Roles.Managers)]
    [HttpPost("decide")]
    public async Task<IActionResult> Decide([FromBody] DecideAvailabilitiesCommand command, CancellationToken ct)
    {
        await _mediator.Send(command, ct);
        return NoContent();
    }

    // Yönetici personel adına girer (doğrudan onaylı).
    [Authorize(Roles = Roles.Managers)]
    [HttpPost]
    public async Task<IActionResult> Create([FromBody] CreateAvailabilityCommand command)
    {
        var result = await _mediator.Send(command);
        return Ok(result);
    }

    // Bir personelin müsaitlik kayıtları.
    [Authorize(Roles = Roles.Leads)]
    [HttpGet]
    public async Task<IActionResult> List([FromQuery] Guid userId)
    {
        var result = await _mediator.Send(new ListAvailabilitiesQuery(userId));
        return Ok(result);
    }

    [Authorize(Roles = Roles.Managers)]
    [HttpDelete("{id}")]
    public async Task<IActionResult> Delete(Guid id)
    {
        await _mediator.Send(new DeleteAvailabilityCommand(id));
        return NoContent();
    }
}