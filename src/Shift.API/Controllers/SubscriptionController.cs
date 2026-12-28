using MediatR;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Shift.API.RateLimiting;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;
using Shift.Application.Features.Subscription;

namespace Shift.API.Controllers;

[ApiController]
[Route("api/[controller]")]
[Authorize(Roles = Roles.Owner)]
public class SubscriptionController : ControllerBase
{
    private readonly IMediator _mediator;

    private readonly ITenantProvider _tenant;
    private readonly CardCodeNotice _notice;

    public SubscriptionController(IMediator mediator, ITenantProvider tenant, CardCodeNotice notice)
    {
        _mediator = mediator;
        _tenant = tenant;
        _notice = notice;
    }

    [HttpGet]
    public async Task<IActionResult> Get() => Ok(await _mediator.Send(new GetSubscriptionQuery()));

    [HttpPost("code")]
    [ServiceFilter<CardCodeLimitFilter>]
    public async Task<IActionResult> Redeem(RedeemCodeCommand command)
    {
        var result = await _mediator.Send(command);
        // Haber işlem tamamlandıktan SONRA: handler içinde kilit tutulur, geri alınırsa yalan haber giderdi.
        // İstemci bağlantıyı koparsa da gitsin diye isteğin iptali kullanılmaz.
        await _notice.SendAsync(_tenant.GetTenantId()!.Value, command.Code, result, CancellationToken.None);
        return Ok(result);
    }
}
