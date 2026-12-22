using MediatR;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Shift.Application.Features.Tips;

namespace Shift.API.Controllers;

// Bahşiş paylaşımı: tek havuz, saat × puan.
[ApiController]
[Route("api/tips")]
[Authorize]
public class TipsController : ControllerBase
{
    private readonly IMediator _mediator;

    public TipsController(IMediator mediator) => _mediator = mediator;

    [Authorize(Roles = Roles.Managers)]
    [HttpGet]
    public async Task<IActionResult> Board([FromQuery] Guid branchId) => Ok(await _mediator.Send(new TipBoardQuery(branchId)));

    [Authorize(Roles = Roles.Managers)]
    [HttpGet("preview")]
    public async Task<IActionResult> Preview([FromQuery] Guid branchId, [FromQuery] DateOnly from, [FromQuery] DateOnly to)
        => Ok(await _mediator.Send(new TipPreviewQuery(branchId, from, to)));

    [Authorize(Roles = Roles.Managers)]
    [HttpPost]
    public async Task<IActionResult> Distribute([FromBody] DistributeTipsCommand command)
        => Ok(new { id = await _mediator.Send(command) });

    [Authorize(Roles = Roles.Managers)]
    [HttpPut("{id:guid}/paid")]
    public async Task<IActionResult> Paid(Guid id, [FromBody] PaidBody body)
    {
        await _mediator.Send(new MarkTipsPaidCommand(id, body.Paid));
        return NoContent();
    }

    [Authorize(Roles = Roles.Managers)]
    [HttpDelete("{id:guid}")]
    public async Task<IActionResult> Delete(Guid id)
    {
        await _mediator.Send(new DeleteTipsCommand(id));
        return NoContent();
    }

    [Authorize(Roles = Roles.Owner)]
    [HttpPut("points")]
    public async Task<IActionResult> Points([FromBody] SetTipPointsCommand command)
    {
        await _mediator.Send(command);
        return NoContent();
    }

    [Authorize(Roles = Roles.Team)]
    [HttpGet("mine")]
    public async Task<IActionResult> Mine() => Ok(await _mediator.Send(new MyTipsQuery()));

    public record PaidBody(bool Paid);
}
