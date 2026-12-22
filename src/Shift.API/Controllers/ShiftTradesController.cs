using MediatR;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Shift.Application.Features.ShiftTrades;

namespace Shift.API.Controllers;

// Personeller arası vardiya takası: öner → karşı personel kabul → yönetici onayı → vardiyalar değişir.
[ApiController]
[Route("api/shift-trades")]
[Authorize]
public class ShiftTradesController : ControllerBase
{
    private readonly IMediator _mediator;

    public ShiftTradesController(IMediator mediator) => _mediator = mediator;

    [HttpGet("mine")]
    public async Task<IActionResult> Mine(CancellationToken ct) => Ok(await _mediator.Send(new MyShiftTradesQuery(), ct));

    [HttpGet("colleagues")]
    public async Task<IActionResult> Colleagues(CancellationToken ct) => Ok(await _mediator.Send(new TradeColleaguesQuery(), ct));

    [HttpGet("shifts")]
    public async Task<IActionResult> Shifts([FromQuery] Guid userId, CancellationToken ct)
        => Ok(await _mediator.Send(new TradeShiftOptionsQuery(userId), ct));

    [Authorize(Roles = Roles.Managers)]
    [HttpGet("pending")]
    public async Task<IActionResult> Pending(CancellationToken ct) => Ok(await _mediator.Send(new PendingShiftTradesQuery(), ct));

    [HttpPost]
    public async Task<IActionResult> Create([FromBody] CreateBody b, CancellationToken ct)
    {
        var id = await _mediator.Send(new CreateShiftTradeCommand(b.TargetUserId, b.Scope, b.RequesterShiftId, b.TargetShiftId, b.WeekStart, b.Note), ct);
        return Ok(new { id });
    }

    [HttpPost("{id:guid}/respond")]
    public async Task<IActionResult> Respond(Guid id, [FromBody] RespondBody b, CancellationToken ct)
    {
        await _mediator.Send(new RespondShiftTradeCommand(id, b.Accept), ct);
        return NoContent();
    }

    [HttpPost("{id:guid}/cancel")]
    public async Task<IActionResult> Cancel(Guid id, CancellationToken ct)
    {
        await _mediator.Send(new CancelShiftTradeCommand(id), ct);
        return NoContent();
    }

    [Authorize(Roles = Roles.Managers)]
    [HttpPost("{id:guid}/decide")]
    public async Task<IActionResult> Decide(Guid id, [FromBody] DecideBody b, CancellationToken ct)
    {
        await _mediator.Send(new DecideShiftTradeCommand(id, b.Approve), ct);
        return NoContent();
    }

    public record CreateBody(Guid TargetUserId, int Scope, Guid? RequesterShiftId, Guid? TargetShiftId, DateOnly? WeekStart, string? Note);
    public record RespondBody(bool Accept);
    public record DecideBody(bool Approve);
}
