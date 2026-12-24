using MediatR;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Shift.Application.Features.TimeClocks.Screens;

namespace Shift.API.Controllers;

// Şube ekranı: dükkânda duran, yalnız giriş-çıkış kodunu gösteren cihaz.
[ApiController]
[Route("api/clock-screens")]
[Authorize(Roles = Roles.Managers)]
public class ClockScreensController(IMediator mediator) : ControllerBase
{
    public const string TokenHeader = "X-Clock-Screen";

    [HttpGet]
    public async Task<IActionResult> List([FromQuery] Guid branchId) => Ok(await mediator.Send(new ListClockScreensQuery(branchId)));

    // Anahtar yalnız bu yanıtta döner; panelin sunucusu çereze yazar, tarayıcıya vermez.
    [HttpPost]
    public async Task<IActionResult> Create([FromBody] CreateClockScreenCommand command) => Ok(await mediator.Send(command));

    [HttpDelete("{id:guid}")]
    public async Task<IActionResult> Remove(Guid id)
    {
        await mediator.Send(new RemoveClockScreenCommand(id));
        return NoContent();
    }

    // Cihazın kendisi çağırır: oturum yok, kimlik başlıktaki anahtar.
    [AllowAnonymous]
    [HttpGet("code")]
    public async Task<IActionResult> Code([FromHeader(Name = TokenHeader)] string? token)
        => Ok(await mediator.Send(new ClockScreenCodeQuery(token ?? "")));
}
