using MediatR;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Shift.Application.Features.Setup;

namespace Shift.API.Controllers;

// Ana sayfadaki "Başlangıç" kartı (yalnız işletme sahibi).
[ApiController]
[Route("api/setup")]
[Authorize(Roles = "Owner")]
public class SetupController : ControllerBase
{
    private readonly IMediator _mediator;

    public SetupController(IMediator mediator) => _mediator = mediator;

    [HttpGet]
    public async Task<IActionResult> Get() => Ok(await _mediator.Send(new SetupGuideQuery()));

    [HttpPost("close")]
    public async Task<IActionResult> Close()
    {
        await _mediator.Send(new CloseSetupGuideCommand());
        return NoContent();
    }
}
