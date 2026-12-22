using Shift.Infrastructure.Push;

namespace Shift.API.Background;

// Kuyruktaki push işlerini sırayla gönderir.
public class PushWorker : BackgroundService
{
    private readonly PushQueue _queue;
    private readonly PushDispatcher _dispatcher;
    private readonly ILogger<PushWorker> _log;

    public PushWorker(PushQueue queue, PushDispatcher dispatcher, ILogger<PushWorker> log)
    {
        _queue = queue;
        _dispatcher = dispatcher;
        _log = log;
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        try
        {
            await foreach (var job in _queue.ReadAllAsync(stoppingToken))
            {
                try { await _dispatcher.DispatchAsync(job, stoppingToken); }
                catch (Exception ex) { _log.LogWarning(ex, "Push gönderimi başarısız"); }
            }
        }
        catch (OperationCanceledException) { }
    }
}
