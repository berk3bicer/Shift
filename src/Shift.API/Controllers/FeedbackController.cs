using MediatR;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Shift.Application.Features.Feedbacks;

namespace Shift.API.Controllers;

[ApiController]
[Route("api/[controller]")]
[Authorize(Roles = Roles.Owner)]
public class FeedbackController : ControllerBase
{
    private readonly IMediator _mediator;

    public FeedbackController(IMediator mediator) => _mediator = mediator;

    [HttpPost]
    public async Task<IActionResult> Send([FromBody] SendFeedbackCommand command)
    {
        await _mediator.Send(command);
        return NoContent();
    }
}
