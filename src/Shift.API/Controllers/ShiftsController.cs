using MediatR;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Shift.Application.Features.Shifts.Create;
using Shift.Application.Features.Shifts.Update;
using Shift.Application.Features.Shifts.Delete;
using Shift.Application.Features.Shifts.List;
using Shift.Application.Features.Shifts.Mine;
using Shift.Application.Features.Shifts.PublishShift;
using Shift.Application.Features.Shifts.PublishWeek;

namespace Shift.API.Controllers;

[ApiController]
[Route("api/[controller]")]
[Authorize]
public class ShiftsController : ControllerBase
{
    private readonly IMediator _mediator;

    public ShiftsController(IMediator mediator)
    {
        _mediator = mediator;
    }

    // Vardiya oluşturma: yalnızca sahip veya yönetici
    [Authorize(Roles = Roles.Leads)]
    [HttpPost]
    public async Task<IActionResult> Create([FromBody] CreateShiftCommand command)
    {
        var result = await _mediator.Send(command);
        return Ok(result);
    }

    // Takvim için vardiya listesi: sahip, yönetici
    [Authorize(Roles = Roles.Leads)]
    [HttpGet]
    public async Task<IActionResult> List(
        [FromQuery] Guid branchId,
        [FromQuery] DateTime rangeStart,
        [FromQuery] DateTime rangeEnd)
    {
        var result = await _mediator.Send(new ListShiftsQuery(branchId, rangeStart, rangeEnd));
        return Ok(result);
    }

    // Personelin KENDİ vardiyaları (salt-okuma). Owner/Manager listeleme ucundan AYRI:
    // yetki [Authorize] (herhangi kimlikli kullanıcı), veri handler'da JWT userId ile
    // sınırlanır — başka personelin vardiyası dönmez.
    [Authorize]
    [HttpGet("mine")]
    public async Task<IActionResult> Mine(
        [FromQuery] DateTime rangeStart,
        [FromQuery] DateTime rangeEnd)
    {
        var result = await _mediator.Send(new MyShiftsQuery(rangeStart, rangeEnd));
        return Ok(result);
    }

    // Vardiya güncelleme: yalnızca sahip veya yönetici
    [Authorize(Roles = Roles.Leads)]
    [HttpPut("{id}")]
    public async Task<IActionResult> Update(Guid id, [FromBody] UpdateShiftCommand command)
    {
        // URL'deki id otorite — body'deki Id ile değiştirilemez (güvenlik).
        var result = await _mediator.Send(command with { Id = id });
        return Ok(result);
    }

    // Vardiya silme: yalnızca sahip veya yönetici
    [Authorize(Roles = Roles.Leads)]
    [HttpDelete("{id}")]
    public async Task<IActionResult> Delete(Guid id)
    {
        await _mediator.Send(new DeleteShiftCommand(id));
        return NoContent();
    }

    // Tek vardiya yayınlama: Draft → Published. Yalnızca sahip/yönetici.
    [Authorize(Roles = Roles.Leads)]
    [HttpPost("{id}/publish")]
    public async Task<IActionResult> Publish(Guid id)
    {
        var result = await _mediator.Send(new PublishShiftCommand(id));
        return Ok(result);
    }

    // Haftayı başka haftaya taslak olarak kopyala ("sonraki haftaya aktar").
    [Authorize(Roles = Roles.Leads)]
    [HttpPost("copy-week")]
    public async Task<IActionResult> CopyWeek([FromBody] Shift.Application.Features.Shifts.CopyWeek.CopyWeekCommand command)
    {
        var result = await _mediator.Send(command);
        return Ok(result);
    }

    // Toplu yayınlama: bir şubenin tarih aralığındaki tüm Draft vardiyaları.
    [Authorize(Roles = Roles.Leads)]
    [HttpPost("publish-week")]
    public async Task<IActionResult> PublishWeek([FromBody] PublishWeekCommand command)
    {
        var result = await _mediator.Send(command);
        return Ok(result);
    }
}