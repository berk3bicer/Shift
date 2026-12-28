using MediatR;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Shift.Application.Features.TimeOff.Balance;

namespace Shift.API.Controllers;

// Yıllık izin bakiyesi ve izin defteri.
[ApiController]
[Route("api/leave")]
[Authorize]
public class LeaveController : ControllerBase
{
    private readonly IMediator _mediator;

    public LeaveController(IMediator mediator) => _mediator = mediator;

    [Authorize(Roles = Roles.Managers)]
    [HttpGet("balances")]
    public async Task<IActionResult> Balances() => Ok(await _mediator.Send(new LeaveBalancesQuery()));

    [Authorize(Roles = Roles.Managers)]
    [HttpGet("{userId:guid}/card")]
    public async Task<IActionResult> Card(Guid userId) => Ok(await _mediator.Send(new LeaveCardQuery(userId)));

    [Authorize(Roles = Roles.Managers)]
    [HttpPut("{userId:guid}/setup")]
    public async Task<IActionResult> Setup(Guid userId, [FromBody] SetupBody body)
    {
        await _mediator.Send(new SetLeaveSetupCommand(userId, body.EmploymentStartDate, body.LeaveMinimumTwenty, body.WeeklyRestDay, body.OpeningDays));
        return NoContent();
    }

    [Authorize(Roles = Roles.Managers)]
    [HttpPost("{userId:guid}/adjustments")]
    public async Task<IActionResult> Adjust(Guid userId, [FromBody] AdjustmentBody body)
        => Ok(new { id = await _mediator.Send(new AddLeaveAdjustmentCommand(userId, body.Days, body.Note)) });

    [Authorize(Roles = Roles.Managers)]
    [HttpDelete("adjustments/{id:guid}")]
    public async Task<IActionResult> RemoveAdjustment(Guid id)
    {
        await _mediator.Send(new RemoveLeaveAdjustmentCommand(id));
        return NoContent();
    }

    [Authorize(Roles = Roles.Team)]
    [HttpGet("mine")]
    public async Task<IActionResult> Mine() => Ok(await _mediator.Send(new MyLeaveQuery()));

    public record SetupBody(DateOnly EmploymentStartDate, bool LeaveMinimumTwenty, DayOfWeek? WeeklyRestDay, decimal? OpeningDays = null);
    public record AdjustmentBody(decimal Days, string Note);
}
