using MediatR;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Shift.Application.Features.ShiftCover;

namespace Shift.API.Controllers;

// "Yerine bul": uygun kişileri sırala, seçilenlere sor, ilk kabul eden vardiyayı alsın.
[ApiController]
[Route("api/shift-cover")]
[Authorize]
public class ShiftCoverController : ControllerBase
{
    private readonly IMediator _mediator;

    public ShiftCoverController(IMediator mediator) => _mediator = mediator;

    public record AskBody(List<Guid> UserIds, string? Note);
    public record RespondBody(bool Accept, int ArriveInMinutes);

    [Authorize(Roles = Roles.Leads)]
    [HttpGet("{shiftId:guid}")]
    public async Task<IActionResult> Get(Guid shiftId, CancellationToken ct) => Ok(await _mediator.Send(new ShiftCoverQuery(shiftId), ct));

    [Authorize(Roles = Roles.Leads)]
    [HttpGet("open")]
    public async Task<IActionResult> Open([FromQuery] Guid branchId, CancellationToken ct)
        => Ok(await _mediator.Send(new OpenCoversQuery(branchId), ct));

    [Authorize(Roles = Roles.Leads)]
    [HttpPost("{shiftId:guid}/ask")]
    public async Task<IActionResult> Ask(Guid shiftId, [FromBody] AskBody body, CancellationToken ct)
        => Ok(new { asked = await _mediator.Send(new AskCoverCommand(shiftId, body.UserIds ?? [], body.Note), ct) });

    [Authorize(Roles = Roles.Leads)]
    [HttpPost("{shiftId:guid}/cancel")]
    public async Task<IActionResult> Cancel(Guid shiftId, CancellationToken ct)
    {
        await _mediator.Send(new CancelCoverCommand(shiftId), ct);
        return NoContent();
    }

    // Bana sorulan, hâlâ açık vardiyalar.
    [HttpGet("mine")]
    public async Task<IActionResult> Mine(CancellationToken ct) => Ok(await _mediator.Send(new MyCoverOffersQuery(), ct));

    [HttpPost("offers/{id:guid}/respond")]
    public async Task<IActionResult> Respond(Guid id, [FromBody] RespondBody body, CancellationToken ct)
    {
        await _mediator.Send(new RespondCoverCommand(id, body.Accept, body.ArriveInMinutes), ct);
        return NoContent();
    }
}
