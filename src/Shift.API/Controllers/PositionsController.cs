using MediatR;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Shift.Application.Features.Positions.Create;
using Shift.Application.Features.Positions.Delete;
using Shift.Application.Features.Positions.List;
using Shift.Application.Features.Positions.Update;

namespace Shift.API.Controllers;

[ApiController]
[Route("api/[controller]")]
[Authorize]
public class PositionsController : ControllerBase
{
    private readonly IMediator _mediator;

    public PositionsController(IMediator mediator)
    {
        _mediator = mediator;
    }

    // Pozisyon oluşturma: sahip veya yönetici
    [Authorize(Roles = Roles.Managers)]
    [HttpPost]
    public async Task<IActionResult> Create([FromBody] CreatePositionCommand command)
    {
        var result = await _mediator.Send(command with { CanSetRate = User.IsInRole("Owner") });
        return Ok(result);
    }

    // Pozisyon listesi: sahip veya yönetici (vardiya kurarken seçilecek)
    [Authorize(Roles = Roles.Panel)]
    [HttpGet]
    public async Task<IActionResult> List()
    {
        var result = await _mediator.Send(new ListPositionsQuery());
        return Ok(result);
    }

    // Pozisyonu düzenle / kullanımdan kaldır.
    [Authorize(Roles = Roles.Managers)]
    [HttpPut("{id:guid}")]
    public async Task<IActionResult> Update(Guid id, [FromBody] UpdateBody body)
    {
        await _mediator.Send(new UpdatePositionCommand(id, body.Name, body.ColorCode, body.HourlyRate, body.IsActive, User.IsInRole("Owner")));
        return NoContent();
    }

    // Kullanılmamışsa siler, geçmişi olanı kullanımdan kaldırır.
    [Authorize(Roles = Roles.Managers)]
    [HttpDelete("{id:guid}")]
    public async Task<IActionResult> Delete(Guid id) => Ok(await _mediator.Send(new DeletePositionCommand(id)));

    public record UpdateBody(string Name, string? ColorCode, decimal? HourlyRate, bool IsActive);
}
