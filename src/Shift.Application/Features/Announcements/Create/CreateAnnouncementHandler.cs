using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Application.Features.Announcements.Audience;
using Shift.Domain.Entities;

namespace Shift.Application.Features.Announcements.Create;

// Duyuruyu kalıcılaştırır + hedef kullanıcılara bildirim FAN-OUT'u yapar (Gün 8 altyapısı).
// Hedef = şube (varsa) ∩ rol (varsa) ya da o gün çalışanlar; gönderen de kapsamdaysa alır (kendi
// duyurusunu kendi zilinde görür). Duyuru + tüm bildirimler tek SaveChanges → atomik
// (ya hepsi gider ya hiçbiri).
public class CreateAnnouncementHandler
    : IRequestHandler<CreateAnnouncementCommand, CreateAnnouncementResult>
{
    private readonly IShiftDbContext _db;
    private readonly ICurrentUserProvider _currentUser;

    public CreateAnnouncementHandler(IShiftDbContext db, ICurrentUserProvider currentUser)
    {
        _db = db;
        _currentUser = currentUser;
    }

    public async Task<CreateAnnouncementResult> Handle(
        CreateAnnouncementCommand request, CancellationToken ct)
    {
        // FK güvenliği: hedef şube bu tenant'a ait mi?
        if (request.BranchId is { } branchId)
        {
            var branchExists = await _db.Branches.AnyAsync(b => b.Id == branchId, ct);
            if (!branchExists)
                throw new InvalidOperationException("Hedef şube bulunamadı.");
        }

        var senderId = _currentUser.GetUserId();

        var announcement = new Announcement
        {
            // TenantId YOK — interceptor damgalar.
            Title = request.Title,
            Body = request.Body,
            BranchId = request.BranchId,
            TargetRole = request.TargetRole,
            WorkDay = AnnouncementAudience.DayOf(request.Workday),
            CreatedByUserId = senderId
        };
        _db.Announcements.Add(announcement);

        // Hesabını açmamış kişi göremez; ekran adını yazana söyler (AnnouncementAudienceQuery).
        var recipientIds = (await AnnouncementAudience.ResolveAsync(_db, request.BranchId, request.TargetRole, announcement.WorkDay, ct))
            .Where(p => p.IsActive).Select(p => p.Id).ToList();

        foreach (var userId in recipientIds)
        {
            // Gönderen de kapsamdaysa kendi zilinde görür ama okuyan sayılmaz.
            if (userId != senderId)
                _db.AnnouncementRecipients.Add(new AnnouncementRecipient { AnnouncementId = announcement.Id, UserId = userId });
            _db.Notifications.Add(new Notification
            {
                UserId = userId,
                Type = NotificationType.AnnouncementPosted,
                Message = announcement.Title,          // inbox'ta başlık görünür
                RelatedEntityId = announcement.Id,     // tıkla → duyuruya git
                BranchId = announcement.BranchId,
                IsRead = false
            });
        }

        await _db.SaveChangesAsync(ct);

        return new CreateAnnouncementResult(announcement.Id, recipientIds.Count);
    }
}
