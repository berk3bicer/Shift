using MediatR;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Shift.Application.Features.Branches.Create;
using Shift.Application.Features.Branches.Delete;
using Shift.Application.Features.Branches.List;
using Shift.Application.Features.Branches.Update;

namespace Shift.API.Controllers;

[ApiController]
[Route("api/[controller]")]
[Authorize] // Tüm endpoint'ler giriş ister (token zorunlu)
public class BranchesController : ControllerBase
{
    private readonly IMediator _mediator;

    public BranchesController(IMediator mediator)
    {
        _mediator = mediator;
    }

    // Şube oluşturma: yalnızca işletme sahibi
    [Authorize(Roles = "Owner")]
    [HttpPost]
    public async Task<IActionResult> Create([FromBody] CreateBranchCommand command)
    {
        var result = await _mediator.Send(command);
        return Ok(result);
    }

    // Ad ve adres: yalnızca işletme sahibi
    [Authorize(Roles = Roles.Owner)]
    [HttpPut("{id:guid}")]
    public async Task<IActionResult> Update(Guid id, [FromBody] BranchBody body)
    {
        await _mediator.Send(new UpdateBranchCommand(id, body.Name, body.Address));
        return NoContent();
    }

    // Hiç kaydı olmayan şube: yalnızca işletme sahibi
    [Authorize(Roles = Roles.Owner)]
    [HttpDelete("{id:guid}")]
    public async Task<IActionResult> Delete(Guid id)
    {
        await _mediator.Send(new DeleteBranchCommand(id));
        return NoContent();
    }

    public record BranchBody(string Name, string? Address);

    // Şubeleri listeleme: panele girenler, kendi şubeleri
    [Authorize(Roles = Roles.Panel)]
    [HttpGet]
    public async Task<IActionResult> List()
    {
        var result = await _mediator.Send(new ListBranchesQuery());
        return Ok(result);
    }
}