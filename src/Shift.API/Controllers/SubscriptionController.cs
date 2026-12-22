using MediatR;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Shift.Application.Features.Subscription;

namespace Shift.API.Controllers;

[ApiController]
[Route("api/[controller]")]
[Authorize(Roles = Roles.Owner)]
public class SubscriptionController : ControllerBase
{
    private readonly IMediator _mediator;

    public SubscriptionController(IMediator mediator) => _mediator = mediator;

    [HttpGet]
    public async Task<IActionResult> Get() => Ok(await _mediator.Send(new GetSubscriptionQuery()));
}
