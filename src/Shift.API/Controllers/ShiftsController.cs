using MediatR;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Shift.Application.Features.Shifts.CommonTimes;
using Shift.Application.Features.Shifts.Compliance;
using Shift.Application.Features.Shifts.Create;
using Shift.Application.Features.Shifts.CreateDays;
using Shift.Application.Features.Shifts.Update;
using Shift.Application.Features.Shifts.Delete;
using Shift.Application.Features.Shifts.List;
using Shift.Application.Features.Shifts.Mine;
using Shift.Application.Features.Shifts.PublishShift;
using Shift.Application.Features.Shifts.PublishWeek;
using Shift.Application.Features.Shifts.Team;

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

    // Aynı saatleri seçilen günlere taslak olarak ekle.
    [Authorize(Roles = Roles.Leads)]
    [HttpPost("days")]
    public async Task<IActionResult> CreateDays([FromBody] CreateShiftDaysCommand command)
        => Ok(await _mediator.Send(command));

    // Şubede son dört haftada sık kullanılan saatler.
    [Authorize(Roles = Roles.Panel)]
    [HttpGet("common-times")]
    public async Task<IActionResult> CommonTimes([FromQuery] Guid branchId, [FromQuery] DateOnly before)
        => Ok(await _mediator.Send(new CommonShiftTimesQuery(branchId, before)));

    // Takvim için vardiya listesi: sahip, yönetici
    [Authorize(Roles = Roles.Panel)]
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

    // Personelin gördüğü ekip çizelgesi: çalıştığı şubenin yayınlanmış haftası (salt-okuma).
    // Şube kapsamı AccessPolicy'de; taslak, ücret, izin ve başkasının notu dönmez.
    [Authorize]
    [HttpGet("team")]
    public async Task<IActionResult> Team(
        [FromQuery] Guid branchId,
        [FromQuery] DateTime rangeStart,
        [FromQuery] DateTime rangeEnd)
    {
        var result = await _mediator.Send(new TeamScheduleQuery(branchId, rangeStart, rangeEnd));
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
    public async Task<IActionResult> Publish(
        Guid id, [FromBody(EmptyBodyBehavior = Microsoft.AspNetCore.Mvc.ModelBinding.EmptyBodyBehavior.Allow)] PublishShiftBody? body)
    {
        var result = await _mediator.Send(new PublishShiftCommand(id, body?.LaborReason));
        return Ok(result);
    }

    public record PublishShiftBody(string? LaborReason);

    // Planın kanun denetimi (çizelgedeki uyarı şeridi).
    [Authorize(Roles = Roles.Leads)]
    [HttpGet("compliance")]
    public async Task<IActionResult> Compliance(
        [FromQuery] Guid branchId, [FromQuery] DateTime rangeStart, [FromQuery] DateTime rangeEnd)
        => Ok(await _mediator.Send(new ScheduleComplianceQuery(branchId, rangeStart, rangeEnd)));

    [Authorize(Roles = Roles.Leads)]
    [HttpGet("compliance/settings")]
    public async Task<IActionResult> LaborCheckSettings() => Ok(await _mediator.Send(new GetLaborCheckSettingsQuery()));

    [Authorize(Roles = "Owner")]
    [HttpPut("compliance/settings")]
    public async Task<IActionResult> UpdateLaborCheckSettings([FromBody] UpdateLaborCheckSettingsCommand command)
    {
        await _mediator.Send(command);
        return NoContent();
    }

    [Authorize(Roles = Roles.Leads)]
    [HttpPost("compliance/reason")]
    public async Task<IActionResult> SetReason([FromBody] SetLaborReasonCommand command)
    {
        await _mediator.Send(command);
        return NoContent();
    }

    // Haftayı başka haftaya taslak olarak kopyala ("sonraki haftaya aktar").
    [Authorize(Roles = Roles.Leads)]
    [HttpPost("copy-week")]
    public async Task<IActionResult> CopyWeek([FromBody] Shift.Application.Features.Shifts.CopyWeek.CopyWeekCommand command)
    {
        var result = await _mediator.Send(command);
        return Ok(result);
    }

    // Az önce eklenen taslakları geri al (şablon / hafta kopyası sonrası).
    [Authorize(Roles = Roles.Leads)]
    [HttpPost("delete-drafts")]
    public async Task<IActionResult> DeleteDrafts([FromBody] DeleteDraftsCommand command)
        => Ok(new { deleted = await _mediator.Send(command) });

    // Yaklaşan haftanın planı yayınlanmadıysa kaç gün önce hatırlatılsın.
    [Authorize(Roles = Roles.Leads)]
    [HttpGet("publish-reminder")]
    public async Task<IActionResult> PublishReminder() => Ok(await _mediator.Send(new GetPublishReminderQuery()));

    [Authorize(Roles = "Owner")]
    [HttpPut("publish-reminder")]
    public async Task<IActionResult> UpdatePublishReminder([FromBody] UpdatePublishReminderCommand command)
    {
        await _mediator.Send(command);
        return NoContent();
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