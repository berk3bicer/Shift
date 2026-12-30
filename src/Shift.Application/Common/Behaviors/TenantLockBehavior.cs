using MediatR;
using Shift.Application.Features.Announcements.Read;
using Shift.Application.Common.Interfaces;
using Shift.Application.Features.Attachments.UploadUrl;
using Shift.Application.Features.Notifications.Dismiss;
using Shift.Application.Features.Notifications.MarkAllRead;
using Shift.Application.Features.Notifications.MarkRead;
using Shift.Application.Features.Push;
using Shift.Application.Features.Staff.Bulk;
using Shift.Application.Features.Staff.Create;
using Shift.Application.Features.Staff.ResendInvite;
using Shift.Application.Features.Staff.SetEmail;

namespace Shift.Application.Common.Behaviors;

// Handler'lar "önce bak, sonra yaz" çalışır (çakışma var mı, vardiya hâlâ boşta mı, açık giriş var mı).
// İki istek aynı anda gelirse ikisi de "boş" görür. Bu yüzden değişiklik istekleri işletme bazında
// SIRAYLA ve tek işlem (transaction) içinde çalışır; ikinci istek birincinin sonucunu görür.
public class TenantLockBehavior<TRequest, TResponse> : IPipelineBehavior<TRequest, TResponse>
    where TRequest : notnull
{
    private readonly ITenantLock _lock;

    public TenantLockBehavior(ITenantLock tenantLock) => _lock = tenantLock;

    public Task<TResponse> Handle(TRequest request, RequestHandlerDelegate<TResponse> next, CancellationToken ct)
        => NeedsLock(request) ? _lock.RunAsync(() => next(), ct) : next();

    private static bool NeedsLock(object request) => request switch
    {
        // E-posta gönderenler: SMTP beklerken bütün işletmeyi bekletmesinler.
        CreateStaffCommand or InviteStaffListCommand or ResendInviteCommand or SetStaffEmailCommand => false,
        // Yalnız kişinin kendi satırı; yarışacak bir kural yok.
        MarkNotificationReadCommand or MarkAllNotificationsReadCommand or ReadAnnouncementsCommand
            or DismissNotificationCommand or DismissReadNotificationsCommand or SubscribePushCommand or UnsubscribePushCommand or CreateUploadUrlCommand => false,
        // Oturumsuz akışlar (işletme henüz belli değil).
        _ when request.GetType().Namespace!.Contains(".Features.Auth.") => false,
        _ => request.GetType().Name.EndsWith("Command")
    };
}
