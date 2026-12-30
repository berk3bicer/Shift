using MediatR;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Shift.API.RateLimiting;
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
    private readonly IConfiguration _config;

    public PushController(IMediator mediator, IVapidKeys keys, IConfiguration config)
    {
        _mediator = mediator;
        _keys = keys;
        _config = config;
    }

    private string ClientIp => ClientIpResolver.Resolve(HttpContext, _config["Bff:SharedSecret"]);

    [HttpGet("public-key")]
    public IActionResult PublicKey() => Ok(new { publicKey = _keys.PublicKey });

    [HttpPost("subscribe")]
    public async Task<IActionResult> Subscribe([FromBody] SubscribeBody body)
    {
        var isNew = await _mediator.Send(new SubscribePushCommand(body.Endpoint, body.P256dh, body.Auth, Request.Headers.UserAgent.ToString(), body.ConsentVersion, ClientIp));
        return Ok(new { isNew });
    }

    [HttpPost("unsubscribe")]
    public async Task<IActionResult> Unsubscribe([FromBody] UnsubscribeBody body)
    {
        await _mediator.Send(new UnsubscribePushCommand(body.Endpoint ?? "", body.Withdraw, ClientIp));
        return NoContent();
    }

    public record SubscribeBody(string Endpoint, string P256dh, string Auth, string? ConsentVersion = null);
    public record UnsubscribeBody(string? Endpoint, bool Withdraw = false);
}
