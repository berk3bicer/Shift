using MediatR;
using Shift.Application.Features.Announcements.Audience;
using Shift.Domain.Entities;

namespace Shift.Application.Features.Announcements.Create;

// Duyuru yayınlar ve hedef kullanıcılara bildirim fan-out'u yapar.
// BranchId null = tüm şubeler; TargetRole null = tüm ekip. İkisi de null = herkese.
public record CreateAnnouncementCommand(
    string Title,
    string Body,
    Guid? BranchId,
    RoleType? TargetRole,
    AnnouncementWorkday? Workday = null   // yalnız bugün ya da yarın çalışanlara (şube ister, rolle birlikte olmaz)
) : IRequest<CreateAnnouncementResult>;

// RecipientCount: kaç kişiye bildirim gitti — yöneticiye geri bildirim.
public record CreateAnnouncementResult(Guid AnnouncementId, int RecipientCount);
