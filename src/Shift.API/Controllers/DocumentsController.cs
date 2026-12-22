using MediatR;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Shift.Application.Features.Documents;

namespace Shift.API.Controllers;

// Personel belge takibi: yalnız var/yok ve son tarih. Dosya yükleme ucu bilerek yok.
[ApiController]
[Route("api/documents")]
[Authorize]
public class DocumentsController : ControllerBase
{
    private readonly IMediator _mediator;

    public DocumentsController(IMediator mediator) => _mediator = mediator;

    [Authorize(Roles = Roles.Owner)]
    [HttpGet]
    public async Task<IActionResult> Board([FromQuery] Guid branchId) => Ok(await _mediator.Send(new DocumentBoardQuery(branchId)));

    [Authorize(Roles = Roles.Owner)]
    [HttpPut("types")]
    public async Task<IActionResult> SaveType([FromBody] SaveDocumentTypeCommand command)
        => Ok(new { id = await _mediator.Send(command) });

    [Authorize(Roles = Roles.Owner)]
    [HttpDelete("types/{id:guid}")]
    public async Task<IActionResult> DeleteType(Guid id)
    {
        await _mediator.Send(new DeleteDocumentTypeCommand(id));
        return NoContent();
    }

    [Authorize(Roles = Roles.Owner)]
    [HttpPost("mark")]
    public async Task<IActionResult> Mark([FromBody] MarkDocumentCommand command)
    {
        await _mediator.Send(command);
        return NoContent();
    }

    [Authorize(Roles = Roles.Team)]
    [HttpGet("mine")]
    public async Task<IActionResult> Mine() => Ok(await _mediator.Send(new MyDocumentsQuery()));

    [Authorize(Roles = Roles.Leads)]
    [HttpGet("schedule")]
    public async Task<IActionResult> Schedule([FromQuery] Guid branchId, [FromQuery] DateTime from, [FromQuery] DateTime to)
        => Ok(await _mediator.Send(new ScheduleDocumentsQuery(branchId, from, to)));
}
