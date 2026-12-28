using MediatR;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Shift.Application.Features.Tasks.Create;
using Shift.Application.Features.Tasks.Update;
using Shift.Application.Features.Tasks.Delete;
using Shift.Application.Features.Tasks.Favorites;
using Shift.Application.Features.Tasks.List;
using Shift.Application.Features.Tasks.Mine;
using Shift.Application.Features.Tasks.Move;
using Shift.Application.Features.Tasks.Reply;

namespace Shift.API.Controllers;

[ApiController]
[Route("api/[controller]")]
[Authorize]
public class TasksController : ControllerBase
{
    private readonly IMediator _mediator;

    public TasksController(IMediator mediator)
    {
        _mediator = mediator;
    }

    // Görev oluşturma/atama: yönetici işi.
    [Authorize(Roles = Roles.Panel)]
    [HttpPost]
    public async Task<IActionResult> Create([FromBody] CreateTaskCommand command)
    {
        var result = await _mediator.Send(command);
        return Ok(result);
    }

    // Pano listesi: sahip/yönetici tüm panoyu görür. (Personel görünümü ileride
    // "bana atananlar" ile ayrı uçtan; şimdilik yönetim panosu.)
    [Authorize(Roles = Roles.Panel)]
    [HttpGet]
    public async Task<IActionResult> List(
        [FromQuery] Guid branchId,
        [FromQuery] int? status,
        [FromQuery] Guid? assignedUserId)
    {
        var result = await _mediator.Send(new ListTasksQuery(branchId, status, assignedUserId));
        return Ok(result);
    }

    // Personele ATANMIŞ görevler (kendi panosu). "Görevi tamamla" (move) zaten Staff'a
    // açıktı ama listeleme değildi — bu uç o asimetriyi kapatır. Owner/Manager pano
    // ucundan AYRI: yetki [Authorize], veri handler'da JWT userId ile sınırlı.
    [Authorize]
    [HttpGet("mine")]
    public async Task<IActionResult> Mine([FromQuery] int? status)
    {
        var result = await _mediator.Send(new MyTasksQuery(status));
        return Ok(result);
    }

    // Görev içeriği/atama güncelleme: yönetici işi. URL'deki id otorite.
    [Authorize(Roles = Roles.Panel)]
    [HttpPut("{id}")]
    public async Task<IActionResult> Update(Guid id, [FromBody] UpdateTaskCommand command)
    {
        await _mediator.Send(command with { Id = id });
        return NoContent();
    }

    // Görev silme: yönetici işi.
    [Authorize(Roles = Roles.Panel)]
    [HttpDelete("{id}")]
    public async Task<IActionResult> Delete(Guid id)
    {
        await _mediator.Send(new DeleteTaskCommand(id));
        return NoContent();
    }

    // Tamamlananları toplu silme. Body: { "branchId": "…", "ids": ["…"] }; silinen sayısı döner.
    [Authorize(Roles = Roles.Panel)]
    [HttpPost("delete-done")]
    public async Task<IActionResult> DeleteDone([FromBody] DeleteDoneTasksCommand command)
        => Ok(new { deleted = await _mediator.Send(command) });

    // ── Favori görevler ──
    [Authorize(Roles = Roles.Panel)]
    [HttpGet("favorites")]
    public async Task<IActionResult> Favorites() => Ok(await _mediator.Send(new ListFavoriteTasksQuery()));

    [Authorize(Roles = Roles.Panel)]
    [HttpPost("favorites")]
    public async Task<IActionResult> AddFavorite([FromBody] SaveFavoriteTaskCommand command)
        => Ok(new { id = await _mediator.Send(command with { Id = null }) });

    [Authorize(Roles = Roles.Panel)]
    [HttpPut("favorites/{id:guid}")]
    public async Task<IActionResult> UpdateFavorite(Guid id, [FromBody] SaveFavoriteTaskCommand command)
    {
        await _mediator.Send(command with { Id = id });
        return NoContent();
    }

    [Authorize(Roles = Roles.Panel)]
    [HttpDelete("favorites/{id:guid}")]
    public async Task<IActionResult> DeleteFavorite(Guid id)
    {
        await _mediator.Send(new DeleteFavoriteTaskCommand(id));
        return NoContent();
    }

    [Authorize(Roles = Roles.Panel)]
    [HttpPost("from-favorites")]
    public async Task<IActionResult> FromFavorites([FromBody] CreateTasksFromFavoritesCommand command)
        => Ok(await _mediator.Send(command));

    // Kanban sütun taşıma (state machine). Personel de kendi görevini ilerletebilir
    // → Owner/Manager/Staff hepsi. Body: { "newStatus": 1 } (TaskItemStatus).
    [Authorize(Roles = Roles.Team)]
    [HttpPost("{id}/move")]
    public async Task<IActionResult> Move(Guid id, [FromBody] MoveTaskRequest body)
    {
        var result = await _mediator.Send(new MoveTaskCommand(id, body.NewStatus));
        return Ok(result);
    }

    // Görevi yapanın yöneticiye cevabı. Body: { "text": "…" }; boş metin cevabı siler.
    [Authorize(Roles = Roles.Team)]
    [HttpPut("{id}/reply")]
    public async Task<IActionResult> Reply(Guid id, [FromBody] ReplyTaskRequest body)
    {
        await _mediator.Send(new ReplyTaskCommand(id, body.Text));
        return NoContent();
    }
}

public record ReplyTaskRequest(string? Text);

// Move gövdesi: yalnızca hedef durum. Id URL'den gelir (otorite).
public record MoveTaskRequest(Shift.Domain.Entities.TaskItemStatus NewStatus);
