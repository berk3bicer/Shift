using MediatR;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Shift.Application.Features.ShiftPool.Decide;
using Shift.Application.Features.ShiftPool.Give;
using Shift.Application.Features.ShiftPool.List;
using Shift.Application.Features.ShiftPool.Mine;
using Shift.Application.Features.ShiftPool.Pending;
using Shift.Application.Features.ShiftPool.State;
using Shift.Application.Features.ShiftPool.Take;
using Shift.Application.Features.ShiftPool.Withdraw;

namespace Shift.API.Controllers;

[ApiController]
[Route("api/shift-pool")]
[Authorize]
public class ShiftPoolController : ControllerBase
{
    private readonly IMediator _mediator;

    public ShiftPoolController(IMediator mediator)
    {
        _mediator = mediator;
    }

    // Havuzdaki açık/sunulmuş vardiyalar — HERKES kendi pozisyon+şubesine göre görür.
    [HttpGet]
    public async Task<IActionResult> List(CancellationToken ct)
    {
        var result = await _mediator.Send(new ListShiftPoolQuery(), ct);
        return Ok(result);
    }

    // Havuz kapalı mı, onay gerekiyor mu — giriş yapan herkes okur.
    [HttpGet("state")]
    public async Task<IActionResult> State(CancellationToken ct)
        => Ok(await _mediator.Send(new ShiftPoolStateQuery(), ct));

    // Havuza bıraktığım, henüz alınmamış vardiyalar (onay bekleyenler dahil).
    [HttpGet("mine")]
    public async Task<IActionResult> Mine(CancellationToken ct)
        => Ok(await _mediator.Send(new MyPoolOffersQuery(), ct));

    // Onay kuyruğu: tüm bekleyen havuz talepleri. Sadece yönetici/sahip.
    [Authorize(Roles = Roles.Managers)]
    [HttpGet("pending")]
    public async Task<IActionResult> Pending(CancellationToken ct)
    {
        var result = await _mediator.Send(new PendingShiftSwapsQuery(), ct);
        return Ok(result);
    }

    // Sun: sahibi kendi vardiyasını havuza koyar. HERKES kendi vardiyası için.
    [HttpPost("give")]
    public async Task<IActionResult> Give([FromBody] GiveShiftCommand command, CancellationToken ct)
    {
        var result = await _mediator.Send(command, ct);
        return Ok(result);
    }

    // Geri çek: sunan kişi, kimse almadan vazgeçer.
    [HttpPost("withdraw")]
    public async Task<IActionResult> Withdraw([FromBody] WithdrawShiftCommand command, CancellationToken ct)
    {
        await _mediator.Send(command, ct);
        return NoContent();
    }

    // Kap: açık/sunulmuş vardiyayı üstlenir. HERKES kendi pozisyonu için.
    [HttpPost("take")]
    public async Task<IActionResult> Take([FromBody] TakeShiftCommand command, CancellationToken ct)
    {
        var result = await _mediator.Send(command, ct);
        return Ok(result);
    }

    // Onaylama: yalnızca yönetici/sahip. URL'deki id otorite.
    [Authorize(Roles = Roles.Managers)]
    [HttpPost("{id}/approve")]
    public async Task<IActionResult> Approve(Guid id, CancellationToken ct)
    {
        var result = await _mediator.Send(new DecideShiftSwapCommand(id, SwapDecision.Approve), ct);
        return Ok(result);
    }

    // Reddetme: yalnızca yönetici/sahip. URL'deki id otorite.
    [Authorize(Roles = Roles.Managers)]
    [HttpPost("{id}/reject")]
    public async Task<IActionResult> Reject(Guid id, CancellationToken ct)
    {
        var result = await _mediator.Send(new DecideShiftSwapCommand(id, SwapDecision.Reject), ct);
        return Ok(result);
    }
}
