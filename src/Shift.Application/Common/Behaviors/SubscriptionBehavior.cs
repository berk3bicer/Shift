using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Features.Announcements.Read;
using Shift.Application.Common.Exceptions;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;
using Shift.Application.Features.Feedbacks;
using Shift.Application.Features.Notifications.Dismiss;
using Shift.Application.Features.Notifications.MarkAllRead;
using Shift.Application.Features.Notifications.MarkRead;
using Shift.Application.Features.PayrollFiles;
using Shift.Application.Features.Push;
using Shift.Application.Features.Staff.Deactivate;
using Shift.Application.Features.Staff.Erase;
using Shift.Application.Features.Subscription;
using Shift.Application.Features.TimeClocks.Breaks;
using Shift.Application.Features.TimeClocks.ClockOut;
using Shift.Application.Features.TimeClocks.Offline;
using Shift.Application.Features.TimeClocks.Scan;
using Shift.Application.Features.TimeClocks.Screens;

namespace Shift.Application.Common.Behaviors;

// Süresi biten işletme salt okunur olur: her değişiklik isteği (…Command) burada durur, okuma ve
// dışa aktarma (…Query) çalışır. Yeni bir istek listeye yazılmadıkça kapalıdır.
public class SubscriptionBehavior<TRequest, TResponse> : IPipelineBehavior<TRequest, TResponse>
    where TRequest : notnull
{
    private readonly IShiftDbContext _db;
    private readonly ITenantProvider _tenant;

    public SubscriptionBehavior(IShiftDbContext db, ITenantProvider tenant)
    {
        _db = db;
        _tenant = tenant;
    }

    public async Task<TResponse> Handle(TRequest request, RequestHandlerDelegate<TResponse> next, CancellationToken ct)
    {
        if (SubscriptionGate.Closes(request))
        {
            var id = _tenant.GetTenantId();
            var tenant = await _db.Tenants.AsNoTracking().FirstOrDefaultAsync(t => t.Id == id, ct);
            if (tenant is null || !SubscriptionRules.Of(tenant, DateTime.UtcNow).CanWrite)
                throw new SubscriptionInactiveException();
        }
        return await next();
    }
}

public static class SubscriptionGate
{
    // Salt okunurken kapanan istek mi?
    public static bool Closes(object request) => request switch
    {
        // Sitedeki fiyat formu oturumsuzdur, işletmesi yoktur.
        AskPriceCommand => false,
        // İçerideki kişi çıkışını yapabilsin. QR okutma çıkışı da taşır; giriş yaparsa içteki
        // ClockInCommand yine buradan geçer ve durur.
        ClockOutCommand or ScanClockCommand or OfflineClockCommand => false,
        // Süren mola da kapatılabilsin; yeni mola giriş gibi kapalıdır.
        EndBreakCommand or CancelBreakRequestCommand => false,
        // Bordro dosyası dışa aktarmadır; yanında yalnız sütun düzeni hatırlanır.
        FillPayrollFileCommand => false,
        // Ayrılan kişinin erişimi her zaman kapatılabilmeli, bilgileri silinebilmeli (KVKK talebi ödemeyi beklemez).
        // Kaybolan cihazın ekranı da öyle.
        DeactivateStaffCommand or EraseStaffCommand or RemoveClockScreenCommand => false,
        // Süresi biten işletme kartındaki kodu kullanabilmeli.
        RedeemCodeCommand => false,
        // Süresi biten işletme de bize yazabilsin.
        SendFeedbackCommand => false,
        // Yalnız kişinin kendi cihazı ve bildirim kutusu.
        MarkNotificationReadCommand or MarkAllNotificationsReadCommand or ReadAnnouncementsCommand
            or DismissNotificationCommand or DismissReadNotificationsCommand or SubscribePushCommand or UnsubscribePushCommand => false,
        // Giriş, şifre, e-posta doğrulama.
        _ when request.GetType().Namespace!.Contains(".Features.Auth.") => false,
        _ => request.GetType().Name.EndsWith("Command")
    };
}
