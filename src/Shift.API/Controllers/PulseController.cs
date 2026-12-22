using MediatR;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Shift.Application.Features.Pulse;

namespace Shift.API.Controllers;

// Vardiya nabzı ve takdir. Kim neyi görür: PulseRules.VisibleTo.
[ApiController]
[Route("api/pulse")]
[Authorize]
public class PulseController : ControllerBase
{
    private readonly IMediator _mediator;

    public PulseController(IMediator mediator) => _mediator = mediator;

    // Son vardiyamın sorusu; yoksa 204.
    [Authorize(Roles = Roles.Team)]
    [HttpGet("mine")]
    public async Task<IActionResult> Mine()
        => await _mediator.Send(new MyPulseQuery()) is { } p ? Ok(p) : NoContent();

    [Authorize(Roles = Roles.Team)]
    [HttpPut("mine")]
    public async Task<IActionResult> Save([FromBody] SavePulseCommand command)
    {
        await _mediator.Send(command);
        return NoContent();
    }

    [Authorize(Roles = Roles.Team)]
    [HttpDelete("mine/{timeClockId:guid}")]
    public async Task<IActionResult> Delete(Guid timeClockId)
    {
        await _mediator.Send(new DeletePulseCommand(timeClockId));
        return NoContent();
    }

    [Authorize(Roles = Roles.Managers)]
    [HttpGet("week")]
    public async Task<IActionResult> Week([FromQuery] Guid branchId, [FromQuery] DateOnly weekStart)
        => Ok(await _mediator.Send(new PulseWeekQuery(branchId, weekStart)));

    [Authorize(Roles = Roles.Managers)]
    [HttpPost("thanks")]
    public async Task<IActionResult> SayThanks([FromBody] SayThanksCommand command)
    {
        await _mediator.Send(command);
        return NoContent();
    }

    [Authorize(Roles = Roles.Team)]
    [HttpGet("thanks/mine")]
    public async Task<IActionResult> MyThanks() => Ok(await _mediator.Send(new MyThanksQuery()));

    [Authorize(Roles = Roles.Leads)]
    [HttpGet("settings")]
    public async Task<IActionResult> Settings() => Ok(await _mediator.Send(new GetPulseSettingsQuery()));

    [Authorize(Roles = Roles.Owner)]
    [HttpPut("settings")]
    public async Task<IActionResult> UpdateSettings([FromBody] UpdatePulseSettingsCommand command)
    {
        await _mediator.Send(command);
        return NoContent();
    }
}
