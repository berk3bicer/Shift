using MediatR;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Shift.Application.Features.PayItems;

namespace Shift.API.Controllers;

// Avans, kesinti, ek ödeme. Para kararı yalnız sahipte.
[ApiController]
[Route("api/pay-items")]
[Authorize]
public class PayItemsController : ControllerBase
{
    private readonly IMediator _mediator;

    public PayItemsController(IMediator mediator) => _mediator = mediator;

    [Authorize(Roles = Roles.Managers)]
    [HttpGet]
    public async Task<IActionResult> List([FromQuery] DateOnly month) => Ok(await _mediator.Send(new PayItemsQuery(month)));

    [Authorize(Roles = Roles.Owner)]
    [HttpPost]
    public async Task<IActionResult> Add([FromBody] AddPayItemCommand command) => Ok(new { ids = await _mediator.Send(command) });

    [Authorize(Roles = Roles.Team)]
    [HttpPost("advances")]
    public async Task<IActionResult> RequestAdvance([FromBody] RequestAdvanceCommand command) => Ok(new { id = await _mediator.Send(command) });

    [Authorize(Roles = Roles.Team)]
    [HttpPost("{id:guid}/withdraw")]
    public async Task<IActionResult> Withdraw(Guid id)
    {
        await _mediator.Send(new WithdrawAdvanceCommand(id));
        return NoContent();
    }

    [Authorize(Roles = Roles.Owner)]
    [HttpPost("{id:guid}/decide")]
    public async Task<IActionResult> Decide(Guid id, [FromBody] DecideBody body)
    {
        await _mediator.Send(new DecideAdvanceCommand(id, body.Approve, body.Amount, body.Month, body.Parts, body.Note));
        return NoContent();
    }

    [Authorize(Roles = Roles.Owner)]
    [HttpPost("{id:guid}/cancel")]
    public async Task<IActionResult> Cancel(Guid id, [FromBody] CancelBody? body)
        => Ok(await _mediator.Send(new CancelPayItemCommand(id, body?.WholeGroup ?? false)));

    [Authorize(Roles = Roles.Team)]
    [HttpGet("mine")]
    public async Task<IActionResult> Mine([FromQuery] DateOnly? month) => Ok(await _mediator.Send(new MyPayItemsQuery(month)));

    [Authorize(Roles = Roles.Team)]
    [HttpGet("settings")]
    public async Task<IActionResult> Settings() => Ok(await _mediator.Send(new GetAdvanceSettingsQuery()));

    [Authorize(Roles = Roles.Owner)]
    [HttpPut("settings")]
    public async Task<IActionResult> UpdateSettings([FromBody] UpdateAdvanceSettingsCommand command)
    {
        await _mediator.Send(command);
        return NoContent();
    }

    public record DecideBody(bool Approve, decimal? Amount = null, DateOnly? Month = null, int Parts = 1, string? Note = null);
    public record CancelBody(bool WholeGroup);
}
