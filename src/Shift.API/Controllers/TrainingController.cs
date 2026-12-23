using MediatR;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Shift.Application.Features.Training;

namespace Shift.API.Controllers;

// Eğitim kartları ve beceri tablosu. Fotoğraf yükleme: AttachmentsController (OwnerType = TrainingCard).
[ApiController]
[Route("api/training")]
[Authorize]
public class TrainingController : ControllerBase
{
    private readonly IMediator _mediator;

    public TrainingController(IMediator mediator) => _mediator = mediator;

    [Authorize(Roles = Roles.Panel)]
    [HttpGet]
    public async Task<IActionResult> Board([FromQuery] Guid branchId) => Ok(await _mediator.Send(new TrainingBoardQuery(branchId)));

    [Authorize(Roles = Roles.Leads)]
    [HttpGet("gaps")]
    public async Task<IActionResult> Gaps([FromQuery] Guid branchId, [FromQuery] DateTime from, [FromQuery] DateTime to)
        => Ok(await _mediator.Send(new SkillGapsQuery(branchId, from, to)));

    [Authorize(Roles = Roles.Teachers)]
    [HttpPut("cards")]
    public async Task<IActionResult> Save([FromBody] SaveTrainingCardCommand command)
        => Ok(new { id = await _mediator.Send(command) });

    [Authorize(Roles = Roles.Teachers)]
    [HttpDelete("cards/{id:guid}")]
    public async Task<IActionResult> Delete(Guid id)
    {
        await _mediator.Send(new DeleteTrainingCardCommand(id));
        return NoContent();
    }

    [Authorize(Roles = Roles.Teachers)]
    [HttpDelete("photos/{id:guid}")]
    public async Task<IActionResult> DeletePhoto(Guid id)
    {
        await _mediator.Send(new DeleteTrainingPhotoCommand(id));
        return NoContent();
    }

    [Authorize(Roles = Roles.Team)]
    [HttpGet("mine")]
    public async Task<IActionResult> Mine() => Ok(await _mediator.Send(new MyTrainingQuery()));

    [Authorize(Roles = Roles.Team)]
    [HttpPost("ready")]
    public async Task<IActionResult> Ready([FromBody] MarkTrainingReadyCommand command)
    {
        await _mediator.Send(command);
        return NoContent();
    }

    // Yönetici, kıdemli ya da işi bilen ekip arkadaşı (AccessPolicy.TrainAsync).
    [Authorize(Roles = Roles.Team)]
    [HttpPost("approve")]
    public async Task<IActionResult> Approve([FromBody] ApproveTrainingCommand command)
    {
        await _mediator.Send(command);
        return NoContent();
    }
}
