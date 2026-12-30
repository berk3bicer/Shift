using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Shift.Application.Common;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;
using Shift.Domain.Entities;
using Shift.Infrastructure.Persistence;

namespace Shift.Infrastructure.Background;

// Deneme ya da ödenmiş dönem bitmeden 7 gün ve 1 gün önce sahibe birer e-posta.
// Hangi hatırlatmanın gittiği Tenant'ta durur (ReminderSentFor + ReminderStage).
public class SubscriptionReminders
{
    private static readonly int[] Stages = [1, 7]; // kalan gün eşikleri, küçükten büyüğe

    private readonly ShiftDbContext _db;
    private readonly IEmailSender _email;
    private readonly AppUrlOptions _appUrl;
    private readonly ILogger<SubscriptionReminders> _log;

    public SubscriptionReminders(ShiftDbContext db, IEmailSender email, AppUrlOptions appUrl, ILogger<SubscriptionReminders> log)
    {
        _db = db;
        _email = email;
        _appUrl = appUrl;
        _log = log;
    }

    public async Task<int> RunAsync(DateTime utcNow, CancellationToken ct)
    {
        var limit = utcNow.AddDays(Stages[^1]);
        var tenants = await _db.Tenants
            .Where(t => t.IsActive && (t.TrialEndsAt > utcNow || t.PaidUntil > utcNow)
                     && t.TrialEndsAt <= limit && (t.PaidUntil == null || t.PaidUntil <= limit))
            .ToListAsync(ct);
        var sent = 0;
        foreach (var t in tenants)
        {
            var end = SubscriptionRules.End(t);
            var stage = Stages.First(s => end <= utcNow.AddDays(s));
            if (t.ReminderSentFor == end && t.ReminderStage <= stage) continue;

            var owners = await _db.UserRoles.IgnoreQueryFilters()
                .Where(ur => ur.TenantId == t.Id && ur.Role.Type == RoleType.Owner && ur.User.IsActive)
                .Select(ur => new { ur.User.Email, ur.User.FullName }).ToListAsync(ct);
            try
            {
                foreach (var o in owners) await SendAsync(t, end, o.Email!, o.FullName, ct);
            }
            catch (Exception ex) when (ex is not OperationCanceledException)
            {
                // İşaretlenmez: bir saat sonraki taramada yeniden denenir.
                _log.LogError(ex, "Abonelik hatırlatması gönderilemedi: {TenantId}", t.Id);
                continue;
            }
            t.ReminderSentFor = end;
            t.ReminderStage = stage;
            await _db.SaveChangesAsync(ct);
            sent += owners.Count;
        }
        return sent;
    }

    private Task SendAsync(Tenant t, DateTime end, string to, string name, CancellationToken ct)
    {
        var trial = t.PaidUntil is null;
        var day = BusinessTime.FromUtc(end).ToString("d MMMM yyyy", new System.Globalization.CultureInfo("tr-TR"));
        var after = trial
            ? "Bu tarihten sonra kayıtlarını görmeye ve indirmeye devam edersin, yeni kayıt ekleyemezsin."
            : $"Ödeme gecikirse {SubscriptionRules.GraceDays} gün daha her şey çalışır, sonra panel salt okunur olur.";
        return _email.SendAsync(to,
            trial ? $"Shiftle: denemen {day} tarihinde bitiyor" : $"Shiftle: aboneliğin {day} tarihinde bitiyor",
            EmailLayout.Build(
                _appUrl,
                trial ? "Ücretsiz denemen bitiyor" : "Abonelik dönemin bitiyor",
                name,
                [$"{t.Name} için {(trial ? "ücretsiz deneme" : "abonelik dönemi")} {day} tarihinde bitiyor.", after],
                "Abonelik sayfasını aç",
                _appUrl.SubscriptionLink,
                "Bu hatırlatma işletme sahiplerine gönderilir."), ct);
    }
}
