using MediatR;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Shift.Application.Common.Authorization;
using Shift.Application.Common.Interfaces;
using Shift.Application.Features.ShiftNotes.Create;
using Shift.Application.Features.ShiftNotes.List;
using Shift.Application.Features.ShiftNotes.Delete;
using Shift.Application.Features.ShiftNotes.Read;
using Shift.Application.Features.ShiftNotes.Resolve;
using Shift.Application.Features.ShiftNotes.Subjects;
using Shift.Application.Features.ShiftNotes.Summary;
using Shift.Domain.Entities;

namespace Shift.API.Controllers;

// Vardiya notları (handoff akışı). Not bırakmak/okumak operasyoneldir → personele açık.
[ApiController]
[Route("api/[controller]")]
[Authorize]
public class ShiftNotesController : ControllerBase
{
    private readonly IMediator _mediator;
    private readonly IShiftDbContext _db;
    private readonly ICurrentUserProvider _currentUser;

    public ShiftNotesController(IMediator mediator, IShiftDbContext db, ICurrentUserProvider currentUser)
    {
        _db = db;
        _currentUser = currentUser;
        _mediator = mediator;
    }

    // Not bırak: vardiyayı kapatan kişi (personel dahil).
    [Authorize(Roles = Roles.Team)]
    [HttpPost]
    public async Task<IActionResult> Create([FromBody] CreateShiftNoteCommand command)
    {
        var result = await _mediator.Send(command);
        return Ok(result);
    }

    // Not akışını oku: sonraki vardiya görsün (personel dahil).
    [Authorize(Roles = Roles.Team)]
    [HttpGet]
    public async Task<IActionResult> List(
        [FromQuery] Guid branchId,
        [FromQuery] DateOnly? fromDate,
        [FromQuery] DateOnly? toDate,
        [FromQuery] NoteCategory? category,
        [FromQuery] string? search,
        [FromQuery] string? subject,
        [FromQuery] bool openOnly = false)
    {
        var result = await _mediator.Send(new ListShiftNotesQuery(branchId, fromDate, toDate, category, search, subject, openOnly));
        return Ok(result);
    }

    // "Okudum".
    [Authorize(Roles = Roles.Team)]
    [HttpPost("read")]
    public async Task<IActionResult> Read([FromBody] ReadShiftNotesCommand command)
    {
        await _mediator.Send(command);
        return NoContent();
    }

    // Arıza giderildi / ürün geldi.
    [Authorize(Roles = Roles.Team)]
    [HttpPut("{id}/resolved")]
    public async Task<IActionResult> Resolve(Guid id, [FromBody] ResolveRequest body)
    {
        await _mediator.Send(new ResolveShiftNoteCommand(id, body.Resolved));
        return NoContent();
    }

    // Adı geçen cihazlar / ürünler.
    [Authorize(Roles = Roles.Team)]
    [HttpGet("subjects")]
    public async Task<IActionResult> Subjects([FromQuery] Guid branchId, [FromQuery] NoteCategory category)
        => Ok(await _mediator.Send(new NoteSubjectsQuery(branchId, category)));

    // Gün özeti.
    [Authorize(Roles = Roles.Panel)]
    [HttpGet("summary")]
    public async Task<IActionResult> Summary([FromQuery] Guid branchId, [FromQuery] DateOnly date)
        => Ok(await _mediator.Send(new DaySummaryQuery(branchId, date)));

    // Not sil: yönetici notlarına bakan her notu, diğerleri yalnız kendi notunu.
    [Authorize(Roles = Roles.Team)]
    [HttpDelete("{id}")]
    public async Task<IActionResult> Delete(Guid id)
    {
        var me = await AccessScope.LoadAsync(_db, _currentUser, HttpContext.RequestAborted);
        var canDeleteAny = me.Can(Permission.ManagerNotes);
        await _mediator.Send(new DeleteShiftNoteCommand(id, canDeleteAny));
        return NoContent();
    }
}

public record ResolveRequest(bool Resolved);
