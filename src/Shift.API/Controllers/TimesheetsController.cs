using MediatR;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Shift.Application.Features.Timesheets;

namespace Shift.API.Controllers;

// Günlük puantaj cetveli ve personel onayı.
[ApiController]
[Route("api/timesheets")]
[Authorize]
public class TimesheetsController : ControllerBase
{
    private const string Xlsx = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
    private readonly IMediator _mediator;

    public TimesheetsController(IMediator mediator) => _mediator = mediator;

    [Authorize(Roles = Roles.Leads)]
    [HttpGet]
    public async Task<IActionResult> Get([FromQuery] DateOnly month, [FromQuery] Guid? branchId)
        => Ok(await _mediator.Send(new TimesheetQuery(month, branchId)));

    [Authorize(Roles = Roles.Leads)]
    [HttpGet("export")]
    public async Task<IActionResult> Export([FromQuery] DateOnly month, [FromQuery] Guid? branchId)
    {
        var file = await _mediator.Send(new ExportTimesheetQuery(month, branchId));
        return File(file.Content, Xlsx, file.FileName);
    }

    [Authorize(Roles = Roles.Managers)]
    [HttpPost("send")]
    public async Task<IActionResult> Send([FromBody] SendTimesheetsCommand command) => Ok(await _mediator.Send(command));

    [Authorize(Roles = Roles.Team)]
    [HttpPost("{id:guid}/respond")]
    public async Task<IActionResult> Respond(Guid id, [FromBody] RespondBody body)
    {
        await _mediator.Send(new RespondTimesheetCommand(id, body.Approve, body.Note, body.Day));
        return NoContent();
    }

    public record RespondBody(bool Approve, string? Note = null, DateOnly? Day = null);
}
