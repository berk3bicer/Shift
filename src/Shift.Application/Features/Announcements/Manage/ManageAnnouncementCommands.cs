using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Domain.Entities;

namespace Shift.Application.Features.Announcements.Manage;

// Düzenleme hedefi değiştirmez, yeni bildirim göndermez; gitmiş bildirimlerin metni güncellenir.
public record UpdateAnnouncementCommand(Guid Id, string Title, string Body) : IRequest;

// Duyuru, bildirimleriyle birlikte gider.
public record DeleteAnnouncementCommand(Guid Id) : IRequest;

public class UpdateAnnouncementValidator : AbstractValidator<UpdateAnnouncementCommand>
{
    public UpdateAnnouncementValidator()
    {
        RuleFor(x => x.Title).NotEmpty().WithMessage("Duyuru başlığı zorunlu.").MaximumLength(200);
        RuleFor(x => x.Body).NotEmpty().WithMessage("Duyuru metni zorunlu.").MaximumLength(4000);
    }
}

public class ManageAnnouncementHandlers : IRequestHandler<UpdateAnnouncementCommand>, IRequestHandler<DeleteAnnouncementCommand>
{
    private readonly IShiftDbContext _db;

    public ManageAnnouncementHandlers(IShiftDbContext db) => _db = db;

    public async Task Handle(UpdateAnnouncementCommand request, CancellationToken ct)
    {
        var announcement = await FindAsync(request.Id, ct);
        announcement.Title = request.Title;
        announcement.Body = request.Body;
        announcement.UpdatedAt = DateTime.UtcNow;
        foreach (var n in await NotificationsAsync(request.Id, ct)) n.Message = request.Title;
        await _db.SaveChangesAsync(ct);
    }

    public async Task Handle(DeleteAnnouncementCommand request, CancellationToken ct)
    {
        _db.Announcements.Remove(await FindAsync(request.Id, ct));
        _db.Notifications.RemoveRange(await NotificationsAsync(request.Id, ct));
        await _db.SaveChangesAsync(ct);
    }

    private async Task<Announcement> FindAsync(Guid id, CancellationToken ct)
        => await _db.Announcements.FirstOrDefaultAsync(a => a.Id == id, ct)
            ?? throw new KeyNotFoundException("Duyuru bulunamadı.");

    private Task<List<Notification>> NotificationsAsync(Guid id, CancellationToken ct)
        => _db.Notifications.Where(n => n.Type == NotificationType.AnnouncementPosted && n.RelatedEntityId == id).ToListAsync(ct);
}
