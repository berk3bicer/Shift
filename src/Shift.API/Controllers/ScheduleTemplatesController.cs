using MediatR;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Shift.Application.Features.ScheduleTemplates;

namespace Shift.API.Controllers;

// Kayıtlı hafta şablonları. Çizelgeyi yöneten herkes kendi şubesinde kullanır.
[ApiController]
[Route("api/schedule-templates")]
[Authorize(Roles = Roles.Leads)]
public class ScheduleTemplatesController : ControllerBase
{
    private readonly IMediator _mediator;

    public ScheduleTemplatesController(IMediator mediator) => _mediator = mediator;

    [HttpGet]
    public async Task<IActionResult> List([FromQuery] Guid branchId)
        => Ok(await _mediator.Send(new ListScheduleTemplatesQuery(branchId)));

    [HttpPost]
    public async Task<IActionResult> Save([FromBody] SaveScheduleTemplateCommand command)
        => Ok(new { id = await _mediator.Send(command) });

    // İhtiyaçtan hafta kur: taslak vardiyaları açar, düzeni şablon olarak saklar.
    [HttpPost("plan")]
    public async Task<IActionResult> Plan([FromBody] PlanWeekCommand command) => Ok(await _mediator.Send(command));

    [HttpPut("{id}")]
    public async Task<IActionResult> Rename(Guid id, [FromBody] RenameScheduleTemplateCommand command)
    {
        await _mediator.Send(command with { Id = id });
        return NoContent();
    }

    [HttpDelete("{id}")]
    public async Task<IActionResult> Delete(Guid id)
    {
        await _mediator.Send(new DeleteScheduleTemplateCommand(id));
        return NoContent();
    }

    [HttpPost("{id}/apply")]
    public async Task<IActionResult> Apply(Guid id, [FromBody] ApplyScheduleTemplateCommand command)
        => Ok(await _mediator.Send(command with { Id = id }));
}
