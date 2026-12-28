using MediatR;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Shift.Application.Features.Account;

namespace Shift.API.Controllers;

// Kişinin kendi hesabına ait seçimler.
[ApiController]
[Route("api/account")]
[Authorize]
public class AccountController : ControllerBase
{
    private readonly IMediator _mediator;

    public AccountController(IMediator mediator) => _mediator = mediator;

    [Authorize(Roles = Roles.Owner)]
    [HttpGet("daily-work")]
    public async Task<IActionResult> DailyWork() => Ok(await _mediator.Send(new GetDailyWorkQuery()));

    [Authorize(Roles = Roles.Owner)]
    [HttpPut("daily-work")]
    public async Task<IActionResult> SetDailyWork([FromBody] UpdateDailyWorkCommand command)
    {
        await _mediator.Send(command);
        return NoContent();
    }
}
