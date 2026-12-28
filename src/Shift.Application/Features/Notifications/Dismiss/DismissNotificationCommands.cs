using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Exceptions;
using Shift.Application.Common.Interfaces;
using Shift.Domain.Entities;

namespace Shift.Application.Features.Notifications.Dismiss;

// Kişi kendi bildirimini siler. Satır gizlenir, silinmez: otomatik hatırlatmalar "gönderildi mi" diye bu tabloya bakar.
public record DismissNotificationCommand(Guid Id) : IRequest;

// Okunmuşların hepsini siler.
public record DismissReadNotificationsCommand : IRequest;

public class DismissNotificationHandlers : IRequestHandler<DismissNotificationCommand>, IRequestHandler<DismissReadNotificationsCommand>
{
    private readonly IShiftDbContext _db;
    private readonly ICurrentUserProvider _currentUser;

    public DismissNotificationHandlers(IShiftDbContext db, ICurrentUserProvider currentUser)
    {
        _db = db;
        _currentUser = currentUser;
    }

    private Guid Me => _currentUser.GetUserId() ?? throw new UnauthorizedAccessException("Oturum bulunamadı.");

    public async Task Handle(DismissNotificationCommand request, CancellationToken ct)
    {
        var n = await _db.Notifications.FirstOrDefaultAsync(x => x.Id == request.Id, ct)
            ?? throw new KeyNotFoundException("Bildirim bulunamadı.");
        if (n.UserId != Me) throw new ForbiddenAccessException("Bu bildirim sana ait değil.");
        Dismiss(n);
        await _db.SaveChangesAsync(ct);
    }

    public async Task Handle(DismissReadNotificationsCommand request, CancellationToken ct)
    {
        var me = Me;
        foreach (var n in await _db.Notifications.Where(x => x.UserId == me && x.IsRead && x.DismissedAt == null).ToListAsync(ct))
            Dismiss(n);
        await _db.SaveChangesAsync(ct);
    }

    private static void Dismiss(Notification n)
    {
        n.IsRead = true;
        n.DismissedAt ??= DateTime.UtcNow;
        n.UpdatedAt = DateTime.UtcNow;
    }
}
