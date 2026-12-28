using MediatR;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Shift.Application.Features.Notifications.Dismiss;
using Shift.Application.Features.Notifications.List;
using Shift.Application.Features.Notifications.MarkAllRead;
using Shift.Application.Features.Notifications.MarkRead;

namespace Shift.API.Controllers;

[ApiController]
[Route("api/[controller]")]
[Authorize]
public class NotificationsController : ControllerBase
{
    private readonly IMediator _mediator;

    public NotificationsController(IMediator mediator)
    {
        _mediator = mediator;
    }

    // Kendi bildirimlerim (UserId token'dan). Login olan herkes.
    [HttpGet]
    public async Task<IActionResult> List()
    {
        var result = await _mediator.Send(new ListNotificationsQuery());
        return Ok(result);
    }

    // Bir bildirimi okundu işaretle. Sadece kendi bildirimini (handler'da kontrol).
    [HttpPost("{id}/read")]
    public async Task<IActionResult> MarkRead(Guid id)
    {
        var result = await _mediator.Send(new MarkNotificationReadCommand(id));
        return Ok(result);
    }

    // Kendi bildirimimi sil.
    [HttpDelete("{id:guid}")]
    public async Task<IActionResult> Delete(Guid id)
    {
        await _mediator.Send(new DismissNotificationCommand(id));
        return NoContent();
    }

    // Okunanları temizle.
    [HttpDelete("read")]
    public async Task<IActionResult> DeleteRead()
    {
        await _mediator.Send(new DismissReadNotificationsCommand());
        return NoContent();
    }

    // Ekranda görünen okunmamışların hepsini okundu işaretler. Body: { "upTo": en yeni bildirimin anı }.
    [HttpPost("read-all")]
    public async Task<IActionResult> MarkAllRead([FromBody] MarkAllNotificationsReadCommand command)
    {
        await _mediator.Send(command);
        return NoContent();
    }
}
