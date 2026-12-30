using System.Data.Common;
using System.Threading.Channels;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Logging.Abstractions;
using Shift.Application.Common;
using Shift.Application.Common.Services;
using Shift.Application.Features.Push;
using Shift.Domain.Entities;
using Shift.Infrastructure.Persistence;
using WebPush;

namespace Shift.Infrastructure.Push;

public record PushJob(Guid UserId, NotificationType Type, string Message, Guid NotificationId, Guid? BranchId = null);

// Bildirim kaydı kalıcılaşınca gönderim kuyruğuna atılır (istek, push servisini beklemez).
public class PushQueue
{
    private readonly Channel<PushJob> _channel = Channel.CreateUnbounded<PushJob>();
    public void Enqueue(PushJob job) => _channel.Writer.TryWrite(job);
    public IAsyncEnumerable<PushJob> ReadAllAsync(CancellationToken ct) => _channel.Reader.ReadAllAsync(ct);
}

// Her başarıyla kaydedilen yeni Notification için push işi üretir. Kayıt bir işlem (transaction)
// içindeyse işler, işlem onaylanana kadar bekletilir: geri alınan değişikliğin push'u gitmez.
// Interceptor DbContext başına (scoped) olduğu için state karışmaz.
public class PushNotificationInterceptor : SaveChangesInterceptor, IDbTransactionInterceptor
{
    private readonly PushQueue _queue;
    private readonly List<PushJob> _pending = new();
    private readonly List<PushJob> _awaitingCommit = new();

    public PushNotificationInterceptor(PushQueue queue) => _queue = queue;

    public override ValueTask<InterceptionResult<int>> SavingChangesAsync(
        DbContextEventData eventData, InterceptionResult<int> result, CancellationToken ct = default)
    {
        _pending.Clear();
        if (eventData.Context is not null)
            foreach (var e in eventData.Context.ChangeTracker.Entries<Notification>().Where(e => e.State == EntityState.Added))
                _pending.Add(new PushJob(e.Entity.UserId, e.Entity.Type, e.Entity.Message, e.Entity.Id, e.Entity.BranchId));
        return base.SavingChangesAsync(eventData, result, ct);
    }

    public override ValueTask<int> SavedChangesAsync(SaveChangesCompletedEventData eventData, int result, CancellationToken ct = default)
    {
        if (eventData.Context?.Database.CurrentTransaction is null)
            foreach (var j in _pending) _queue.Enqueue(j);
        else
            _awaitingCommit.AddRange(_pending);
        _pending.Clear();
        return base.SavedChangesAsync(eventData, result, ct);
    }

    public Task TransactionCommittedAsync(DbTransaction transaction, TransactionEndEventData eventData, CancellationToken ct = default)
    {
        foreach (var j in _awaitingCommit) _queue.Enqueue(j);
        _awaitingCommit.Clear();
        return Task.CompletedTask;
    }

    public Task TransactionRolledBackAsync(DbTransaction transaction, TransactionEndEventData eventData, CancellationToken ct = default)
    {
        _awaitingCommit.Clear();
        return Task.CompletedTask;
    }

    public override Task SaveChangesFailedAsync(DbContextErrorEventData eventData, CancellationToken ct = default)
    {
        _pending.Clear();
        return base.SaveChangesFailedAsync(eventData, ct);
    }
}

// Abonelikteki cihazlara şifreli push gönderir; süresi dolmuş (404/410) abonelikleri siler.
public class PushDispatcher
{
    private readonly IServiceScopeFactory _scopes;
    private readonly VapidKeys _keys;
    private readonly AppUrlOptions _appUrl;
    private readonly ILogger<PushDispatcher> _log;

    // Tek istemci: her gönderimde yenisi bağlantıları tüketir. Yanıt vermeyen servis sırayı tıkamasın.
    private static readonly WebPushClient Client = new(new HttpClient(
        new SocketsHttpHandler { PooledConnectionLifetime = TimeSpan.FromMinutes(5), ConnectCallback = PublicHttp.ConnectAsync }) { Timeout = TimeSpan.FromSeconds(15) });

    public PushDispatcher(IServiceScopeFactory scopes, VapidKeys keys, AppUrlOptions appUrl, ILogger<PushDispatcher>? log = null)
    {
        _scopes = scopes;
        _keys = keys;
        _appUrl = appUrl;
        _log = log ?? NullLogger<PushDispatcher>.Instance;
    }

    // Test için değiştirilebilir gönderici.
    public Func<WebPush.PushSubscription, string, Dictionary<string, object>, CancellationToken, Task> Sender { get; set; } =
        (sub, payload, options, ct) => Client.SendNotificationAsync(sub, payload, options, ct);

    public async Task DispatchAsync(PushJob job, CancellationToken ct)
    {
        using var scope = _scopes.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ShiftDbContext>();
        var subs = await db.PushSubscriptions.IgnoreQueryFilters().Where(s => s.UserId == job.UserId).ToListAsync(ct);
        if (subs.Count == 0) return;
        // Son kapı: rızasını geri alan kişiye, silinmemiş bir adres kalsa bile gönderilmez.
        if (await PushConsent.LastAsync(db, job.UserId, ct) == ConsentSource.PushWithdrawn)
        {
            db.PushSubscriptions.RemoveRange(subs);
            await db.SaveChangesAsync(ct);
            return;
        }

        // Uygulama simgesindeki kırmızı sayı.
        var unread = await db.Notifications.IgnoreQueryFilters().CountAsync(n => n.UserId == job.UserId && !n.IsRead && n.DismissedAt == null, ct);

        var (title, url) = NotificationText.For(job.Type);
        // Bildirimin kimliği adreste gider: dokunulunca okundu sayılır.
        var path = $"{url}?b={job.NotificationId}";
        // Birden çok şubesi olan, haberin hangisinden geldiğini kilit ekranında görür.
        var body = job.BranchId is { } branchId
            && (await RecipientBranches.LoadAsync(db, job.UserId, ct)).TryGetValue(branchId, out var branch)
            && !RecipientBranches.Names(job.Message, branch) ? $"{branch} · {job.Message}" : job.Message;
        // "web_push" + "notification" iPhone'un kendi biçimidir (Declarative Web Push): service worker
        // bir nedenle gösteremezse telefon bildirimi kendisi gösterir. Diğerleri sw.js'te okunur.
        var payload = System.Text.Json.JsonSerializer.Serialize(new
        {
            web_push = 8030,
            notification = new { title, body, navigate = _appUrl.Page(path), lang = "tr", dir = "ltr", app_badge = unread.ToString() },
            path,
            unread,
            id = job.NotificationId
        });
        var options = new Dictionary<string, object>
        {
            ["vapidDetails"] = new VapidDetails(_keys.Subject, _keys.PublicKey, _keys.PrivateKey),
            ["TTL"] = (int)NotificationText.KeepFor(job.Type).TotalSeconds,
            // Uykudaki Android telefon normal öncelikli bildirimi dakikalarca bekletebilir.
            ["headers"] = new Dictionary<string, object> { ["Urgency"] = "high" }
        };
        var gone = new List<Domain.Entities.PushSubscription>();

        foreach (var s in subs)
        {
            try
            {
                await Sender(new WebPush.PushSubscription(s.Endpoint, s.P256dh, s.Auth), payload, options, ct);
            }
            catch (WebPushException ex) when (ex.StatusCode is System.Net.HttpStatusCode.NotFound or System.Net.HttpStatusCode.Gone)
            {
                gone.Add(s); // cihaz aboneliği iptal etmiş
            }
            catch (Exception ex)
            {
                // Bildirim kaydı zaten kalıcı, push kaybı işi durdurmaz; ama nedeni görünsün.
                // Adresin tamamı cihazı tanıtır, yalnız sunucu adı yazılır.
                var host = Uri.TryCreate(s.Endpoint, UriKind.Absolute, out var uri) ? uri.Host : "bilinmiyor";
                _log.LogWarning("Push gönderilemedi: {Host} {Status} {Error}",
                    host, (ex as WebPushException)?.StatusCode, ex.Message);
            }
        }
        if (gone.Count > 0)
        {
            db.PushSubscriptions.RemoveRange(gone);
            await db.SaveChangesAsync(ct);
        }
    }
}
