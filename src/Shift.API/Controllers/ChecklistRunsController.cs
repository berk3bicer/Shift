using MediatR;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Shift.Application.Features.ChecklistRuns.Start;
using Shift.Application.Features.ChecklistRuns.Check;
using Shift.Application.Features.ChecklistRuns.Comment;
using Shift.Application.Features.ChecklistRuns.Correct;
using Shift.Application.Features.ChecklistRuns.Delete;
using Shift.Application.Features.ChecklistRuns.Get;
using Shift.Application.Features.ChecklistRuns.Logbook;
using Shift.Application.Features.ChecklistRuns.List;
using Shift.Application.Features.ChecklistRuns.Mine;

namespace Shift.API.Controllers;

// Kontrol listesi ÇALIŞTIRMALARI (doldurulmuş örnek). Personel açılışı başlatır ve
// maddeleri işaretler → hepsi personele açık; şube sınırı AccessPolicy'de.
[ApiController]
[Route("api/[controller]")]
[Authorize]
public class ChecklistRunsController : ControllerBase
{
    private readonly IMediator _mediator;

    public ChecklistRunsController(IMediator mediator)
    {
        _mediator = mediator;
    }

    // Çalıştırma başlat (şablondan snapshot). Personel de başlatabilir (açılışı yapan kişi).
    [Authorize(Roles = Roles.Team)]
    [HttpPost]
    public async Task<IActionResult> Start([FromBody] StartChecklistRunCommand command)
    {
        var result = await _mediator.Send(command);
        return Ok(result);
    }

    // Madde işaretle/işareti kaldır. Personel kendi açılış maddelerini işaretler.
    // URL'deki runId + itemId otorite; gövde yalnız durum + not.
    [Authorize(Roles = Roles.Team)]
    [HttpPost("{runId}/items/{itemId}/check")]
    public async Task<IActionResult> Check(Guid runId, Guid itemId, [FromBody] CheckItemRequest body)
    {
        var result = await _mediator.Send(
            new CheckChecklistItemCommand(runId, itemId, body.IsChecked, body.Note, body.Value, body.Skip));
        return Ok(result);
    }

    // Personelin maddeye notu. Boş metin notu siler.
    [Authorize(Roles = Roles.Team)]
    [HttpPut("{runId}/items/{itemId}/comment")]
    public async Task<IActionResult> Comment(Guid runId, Guid itemId, [FromBody] ItemCommentRequest body)
    {
        await _mediator.Send(new CommentChecklistItemCommand(runId, itemId, body.Text));
        return NoContent();
    }

    // Sınır dışı ölçümden sonra ne yapıldığı.
    [Authorize(Roles = Roles.Team)]
    [HttpPost("{runId}/items/{itemId}/correction")]
    public async Task<IActionResult> Correct(Guid runId, Guid itemId, [FromBody] CorrectionRequest body)
    {
        await _mediator.Send(new CorrectReadingCommand(runId, itemId, body.Note));
        return NoContent();
    }

    // Yanlışlıkla açılan, dokunulmamış turu sil.
    [Authorize(Roles = Roles.Panel)]
    [HttpDelete("{runId:guid}")]
    public async Task<IActionResult> Delete(Guid runId)
    {
        await _mediator.Send(new DeleteChecklistRunCommand(runId));
        return NoContent();
    }

    // Hijyen defteri dökümü.
    [Authorize(Roles = Roles.Panel)]
    [HttpGet("logbook")]
    public async Task<IActionResult> Logbook([FromQuery] Guid branchId, [FromQuery] DateOnly from, [FromQuery] DateOnly to)
        => Ok(await _mediator.Send(new LogbookQuery(branchId, from, to)));

    // Vardiyam gereği bana düşen, bitmemiş listeler.
    [Authorize(Roles = Roles.Team)]
    [HttpGet("mine")]
    public async Task<IActionResult> Mine() => Ok(await _mediator.Send(new MyChecklistsQuery()));

    // Tek çalıştırma detayı (kim/ne zaman işaretledi) — yönetici raporu + personel görünümü.
    [Authorize(Roles = Roles.Team)]
    [HttpGet("{runId}")]
    public async Task<IActionResult> Get(Guid runId)
    {
        var result = await _mediator.Send(new GetChecklistRunQuery(runId));
        if (result is null) return NotFound();
        return Ok(result);
    }

    // Şubenin çalıştırmaları: "bugün açılış yapıldı mı?" Personel de kendi şubesini görür;
    // yoksa başlattığı listeye geri dönemez.
    [Authorize(Roles = Roles.Team)]
    [HttpGet]
    public async Task<IActionResult> List(
        [FromQuery] Guid branchId,
        [FromQuery] int? type,
        [FromQuery] DateOnly? fromDate,
        [FromQuery] DateOnly? toDate)
    {
        var result = await _mediator.Send(
            new ListChecklistRunsQuery(branchId, type, fromDate, toDate));
        return Ok(result);
    }
}

// Check gövdesi: işaret durumu + opsiyonel not. runId/itemId URL'den (otorite).
public record CheckItemRequest(bool IsChecked, string? Note, decimal? Value = null, bool Skip = false);
public record CorrectionRequest(string Note);
public record ItemCommentRequest(string? Text);
