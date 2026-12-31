using MediatR;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Shift.Application.Features.Setup;
using Shift.Application.Features.Setup.Sectors;

namespace Shift.API.Controllers;

// Ana sayfadaki "Başlangıç" kartı ve sektöre göre hazır kurulum.
[ApiController]
[Route("api/setup")]
[Authorize]
public class SetupController : ControllerBase
{
    private readonly IMediator _mediator;

    public SetupController(IMediator mediator) => _mediator = mediator;

    [HttpGet]
    [Authorize(Roles = "Owner")]
    public async Task<IActionResult> Get() => Ok(await _mediator.Send(new SetupGuideQuery()));

    [HttpPost("close")]
    [Authorize(Roles = "Owner")]
    public async Task<IActionResult> Close()
    {
        await _mediator.Send(new CloseSetupGuideCommand());
        return NoContent();
    }

    // Hazır örnekleri liste ya da eğitim hazırlayan da görür (AccessPolicy); uygulamak sahibin.
    [HttpGet("sector")]
    public async Task<IActionResult> Sector([FromQuery] int? type) => Ok(await _mediator.Send(new SectorPackQuery(type)));

    [HttpPost("sector")]
    [Authorize(Roles = "Owner")]
    public async Task<IActionResult> ApplySector(ApplySectorPackCommand command) => Ok(await _mediator.Send(command));
}
