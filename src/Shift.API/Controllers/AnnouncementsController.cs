using MediatR;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Shift.Application.Features.Announcements.Create;
using Shift.Application.Features.Announcements.List;
using Shift.Application.Features.Announcements.Manage;
using Shift.Application.Features.Announcements.Get;
using Shift.Application.Features.Announcements.Mine;

namespace Shift.API.Controllers;

// Duyurular (tek yönlü, yöneticiden role/ekibe). Oluşturma/liste yönetici; tekil
// görüntüleme personele açık (bildirimden tıklayıp okur).
[ApiController]
[Route("api/[controller]")]
[Authorize]
public class AnnouncementsController : ControllerBase
{
    private readonly IMediator _mediator;

    public AnnouncementsController(IMediator mediator)
    {
        _mediator = mediator;
    }

    // Duyuru yayınla + hedef kullanıcılara bildirim: yöneticiden.
    [Authorize(Roles = Roles.Managers)]
    [HttpPost]
    public async Task<IActionResult> Create([FromBody] CreateAnnouncementCommand command)
    {
        var result = await _mediator.Send(command);
        return Ok(result);
    }

    // Duyuru listesi (yönetim görünümü).
    [Authorize(Roles = Roles.Managers)]
    [HttpGet]
    public async Task<IActionResult> List(
        [FromQuery] Guid? branchId,
        [FromQuery] int? targetRole)
    {
        var result = await _mediator.Send(new ListAnnouncementsQuery(branchId, targetRole));
        return Ok(result);
    }

    // Bana yönelik duyurular: personel ekranı.
    [Authorize(Roles = Roles.Team)]
    [HttpGet("mine")]
    public async Task<IActionResult> Mine() => Ok(await _mediator.Send(new MyAnnouncementsQuery()));

    // Başlık ve metin; hedef değişmez.
    [Authorize(Roles = Roles.Managers)]
    [HttpPut("{id:guid}")]
    public async Task<IActionResult> Update(Guid id, [FromBody] UpdateBody body)
    {
        await _mediator.Send(new UpdateAnnouncementCommand(id, body.Title, body.Body));
        return NoContent();
    }

    [Authorize(Roles = Roles.Managers)]
    [HttpDelete("{id:guid}")]
    public async Task<IActionResult> Delete(Guid id)
    {
        await _mediator.Send(new DeleteAnnouncementCommand(id));
        return NoContent();
    }

    public record UpdateBody(string Title, string Body);

    // Tek duyuru: personel bildirimden tıklayıp okur.
    [Authorize(Roles = Roles.Team)]
    [HttpGet("{id}")]
    public async Task<IActionResult> Get(Guid id)
    {
        var result = await _mediator.Send(new GetAnnouncementQuery(id));
        if (result is null) return NotFound();
        return Ok(result);
    }
}
