using MediatR;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Shift.Application.Features.Roles;
using Shift.Domain.Entities;

namespace Shift.API.Controllers;

// İşletmenin kendi rolleri ve izinleri. Yetkiyi belirlediği için YALNIZ sahip.
[ApiController]
[Route("api/roles")]
[Authorize(Roles = Roles.Owner)]
public class RolesController : ControllerBase
{
    private readonly IMediator _mediator;

    public RolesController(IMediator mediator) => _mediator = mediator;

    [HttpGet]
    public async Task<IActionResult> List() => Ok(await _mediator.Send(new ListRolesQuery()));

    [HttpPost]
    public async Task<IActionResult> Create([FromBody] RoleBody body)
        => Ok(new { id = await _mediator.Send(new SaveRoleCommand(null, body.Name, body.Permissions, body.UnderManager)) });

    [HttpPut("{id:guid}")]
    public async Task<IActionResult> Update(Guid id, [FromBody] RoleBody body)
    {
        await _mediator.Send(new SaveRoleCommand(id, body.Name, body.Permissions, body.UnderManager));
        return NoContent();
    }

    [HttpDelete("{id:guid}")]
    public async Task<IActionResult> Delete(Guid id)
    {
        await _mediator.Send(new DeleteRoleCommand(id));
        return NoContent();
    }

    public record RoleBody(string Name, Permission Permissions, bool UnderManager = true);
}
