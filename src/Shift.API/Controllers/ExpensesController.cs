using MediatR;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Shift.Application.Features.Expenses;

namespace Shift.API.Controllers;

// İşletme giderleri: yalnız sahip.
[ApiController]
[Route("api/expenses")]
[Authorize(Roles = Roles.Owner)]
public class ExpensesController : ControllerBase
{
    private readonly IMediator _mediator;

    public ExpensesController(IMediator mediator) => _mediator = mediator;

    [HttpGet]
    public async Task<IActionResult> List([FromQuery] DateOnly month) => Ok(await _mediator.Send(new ExpensesQuery(month)));

    [HttpPost]
    public async Task<IActionResult> Add([FromBody] AddExpenseCommand command) => Ok(new { id = await _mediator.Send(command) });

    [HttpPost("{id:guid}/cancel")]
    public async Task<IActionResult> Cancel(Guid id)
    {
        await _mediator.Send(new CancelExpenseCommand(id));
        return NoContent();
    }
}
