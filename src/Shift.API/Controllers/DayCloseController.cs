using MediatR;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Shift.Application.Features.DayClosing;

namespace Shift.API.Controllers;

// Günü kapat. İzin (DayClose) ve şube sınırı AccessPolicy'de.
[ApiController]
[Route("api/day-close")]
[Authorize(Roles = Roles.Panel)]
public class DayCloseController : ControllerBase
{
    private readonly IMediator _mediator;

    public DayCloseController(IMediator mediator) => _mediator = mediator;

    [HttpGet]
    public async Task<IActionResult> Get([FromQuery] Guid branchId, [FromQuery] DateOnly date)
        => Ok(await _mediator.Send(new DayCloseQuery(branchId, date)));

    [HttpGet("history")]
    public async Task<IActionResult> History([FromQuery] Guid branchId)
        => Ok(await _mediator.Send(new DayCloseHistoryQuery(branchId)));

    [HttpPost]
    public async Task<IActionResult> Close([FromBody] CloseDayCommand command) => Ok(await _mediator.Send(command));

    [HttpDelete("{id:guid}")]
    public async Task<IActionResult> Reopen(Guid id)
    {
        await _mediator.Send(new ReopenDayCommand(id));
        return NoContent();
    }
}
