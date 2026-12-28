using MediatR;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Shift.API.RateLimiting;
using Shift.Application.Features.Subscription;

namespace Shift.API.Controllers;

// Tanıtım sitesinin sunucusu çağırır (marketing/app/fiyat-iste/route.ts); API dışarıya kapalıdır.
[ApiController]
[Route("api/price-requests")]
[AllowAnonymous]
public class PriceRequestsController(IMediator mediator) : ControllerBase
{
    // Her istek bize bir e-posta demek: kayıt ile aynı dar sınır.
    [EnableRateLimiting(AuthRateLimitPolicies.AuthStrict)]
    [HttpPost]
    public async Task<IActionResult> Ask([FromBody] AskPriceCommand command)
    {
        await mediator.Send(command);
        return NoContent();
    }
}
