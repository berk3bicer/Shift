using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Domain.Entities;

namespace Shift.Application.Features.Announcements.Read;

// Kişi Duyurular sayfasını açtı: ekranda görünenler okundu, zildeki bildirimleri de okunmuş sayılır.
public record ReadAnnouncementsCommand(List<Guid> Ids) : IRequest;

// Yazan ve yönetici için: kim, ne zaman okudu (ReadAt boşsa henüz okumadı).
public record AnnouncementReadersQuery(Guid Id) : IRequest<IReadOnlyList<AnnouncementReaderDto>>;
public record AnnouncementReaderDto(string FullName, DateTime? ReadAt);

public class ReadAnnouncementsValidator : AbstractValidator<ReadAnnouncementsCommand>
{
    public ReadAnnouncementsValidator()
        => RuleFor(x => x.Ids).Must(i => i is { Count: > 0 and <= 500 }).WithMessage("Okunacak duyuru yok.");
}

public class AnnouncementReadHandlers : IRequestHandler<ReadAnnouncementsCommand>,
    IRequestHandler<AnnouncementReadersQuery, IReadOnlyList<AnnouncementReaderDto>>
{
    private readonly IShiftDbContext _db;
    private readonly ICurrentUserProvider _currentUser;

    public AnnouncementReadHandlers(IShiftDbContext db, ICurrentUserProvider currentUser)
    {
        _db = db;
        _currentUser = currentUser;
    }

    public async Task Handle(ReadAnnouncementsCommand r, CancellationToken ct)
    {
        var me = _currentUser.GetUserId();
        var now = DateTime.UtcNow;
        foreach (var row in await _db.AnnouncementRecipients
                     .Where(x => x.UserId == me && x.ReadAt == null && r.Ids.Contains(x.AnnouncementId)).ToListAsync(ct))
            row.ReadAt = now;
        foreach (var n in await _db.Notifications.Where(n => n.UserId == me && !n.IsRead && n.Type == NotificationType.AnnouncementPosted
                     && n.RelatedEntityId != null && r.Ids.Contains(n.RelatedEntityId.Value)).ToListAsync(ct))
            n.IsRead = true;
        await _db.SaveChangesAsync(ct);
    }

    public async Task<IReadOnlyList<AnnouncementReaderDto>> Handle(AnnouncementReadersQuery q, CancellationToken ct)
        => (await _db.AnnouncementRecipients.Where(x => x.AnnouncementId == q.Id)
                .Select(x => new AnnouncementReaderDto(x.User.FullName, x.ReadAt)).ToListAsync(ct))
            .OrderBy(x => x.FullName, StringComparer.Create(new("tr-TR"), false)).ToList();
}
