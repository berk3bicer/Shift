using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;

namespace Shift.Application.Features.Notifications.MarkAllRead;

// Kişinin kendi okunmamış bildirimlerini okundu yapar. UpTo: ekranda görünen en yeni bildirimin anı;
// liste açıkken düşen ve henüz görülmemiş bildirim okunmuş sayılmaz.
public record MarkAllNotificationsReadCommand(DateTime UpTo) : IRequest;

public class MarkAllNotificationsReadHandler : IRequestHandler<MarkAllNotificationsReadCommand>
{
    private readonly IShiftDbContext _db;
    private readonly ICurrentUserProvider _currentUser;

    public MarkAllNotificationsReadHandler(IShiftDbContext db, ICurrentUserProvider currentUser)
    {
        _db = db;
        _currentUser = currentUser;
    }

    public async Task Handle(MarkAllNotificationsReadCommand request, CancellationToken ct)
    {
        var userId = _currentUser.GetUserId() ?? throw new UnauthorizedAccessException("Oturum bulunamadı.");
        var upTo = request.UpTo.ToUniversalTime();
        var unread = await _db.Notifications
            .Where(n => n.UserId == userId && !n.IsRead && n.CreatedAt <= upTo).ToListAsync(ct);
        foreach (var n in unread)
        {
            n.IsRead = true;
            n.UpdatedAt = DateTime.UtcNow;
        }
        await _db.SaveChangesAsync(ct);
    }
}
