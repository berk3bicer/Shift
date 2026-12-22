using System.Data.Common;
using System.Threading.Channels;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Logging.Abstractions;
using Shift.Application.Common.Services;
using Shift.Domain.Entities;
using Shift.Infrastructure.Persistence;
using WebPush;

namespace Shift.Infrastructure.Push;

public record PushJob(Guid UserId, NotificationType Type, string Message);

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
                _pending.Add(new PushJob(e.Entity.UserId, e.Entity.Type, e.Entity.Message));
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
    private readonly ILogger<PushDispatcher> _log;

    public PushDispatcher(IServiceScopeFactory scopes, VapidKeys keys, ILogger<PushDispatcher>? log = null)
    {
        _scopes = scopes;
        _keys = keys;
        _log = log ?? NullLogger<PushDispatcher>.Instance;
    }

    // Test için değiştirilebilir gönderici.
    public Func<WebPush.PushSubscription, string, VapidDetails, CancellationToken, Task> Sender { get; set; } =
        async (sub, payload, vapid, ct) => await new WebPushClient().SendNotificationAsync(sub, payload, vapid, ct);

    public async Task DispatchAsync(PushJob job, CancellationToken ct)
    {
        using var scope = _scopes.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ShiftDbContext>();
        var subs = await db.PushSubscriptions.IgnoreQueryFilters().Where(s => s.UserId == job.UserId).ToListAsync(ct);
        if (subs.Count == 0) return;

        var (title, url) = NotificationText.For(job.Type);
        var payload = System.Text.Json.JsonSerializer.Serialize(new { title, body = job.Message, url });
        var vapid = new VapidDetails(_keys.Subject, _keys.PublicKey, _keys.PrivateKey);
        var gone = new List<Domain.Entities.PushSubscription>();

        foreach (var s in subs)
        {
            try
            {
                await Sender(new WebPush.PushSubscription(s.Endpoint, s.P256dh, s.Auth), payload, vapid, ct);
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
