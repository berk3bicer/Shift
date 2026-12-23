using MediatR;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Shift.Application.Common.Interfaces;
using Shift.Application.Features.Push;

namespace Shift.API.Controllers;

// Web push: tarayıcıya VAPID public key verir, cihaz aboneliğini kaydeder/siler.
[ApiController]
[Route("api/push")]
[Authorize]
public class PushController : ControllerBase
{
    private readonly IMediator _mediator;
    private readonly IVapidKeys _keys;

    public PushController(IMediator mediator, IVapidKeys keys)
    {
        _mediator = mediator;
        _keys = keys;
    }

    [HttpGet("public-key")]
    public IActionResult PublicKey() => Ok(new { publicKey = _keys.PublicKey });

    [HttpPost("subscribe")]
    public async Task<IActionResult> Subscribe([FromBody] SubscribeBody body)
    {
        var isNew = await _mediator.Send(new SubscribePushCommand(body.Endpoint, body.P256dh, body.Auth, Request.Headers.UserAgent.ToString()));
        return Ok(new { isNew });
    }

    [HttpPost("unsubscribe")]
    public async Task<IActionResult> Unsubscribe([FromBody] UnsubscribeBody body)
    {
        await _mediator.Send(new UnsubscribePushCommand(body.Endpoint));
        return NoContent();
    }

    public record SubscribeBody(string Endpoint, string P256dh, string Auth);
    public record UnsubscribeBody(string Endpoint);
}
