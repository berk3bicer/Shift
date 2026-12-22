using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Shift.Application.Common.Services;
using Shift.Infrastructure.Background;
using Shift.Infrastructure.Persistence;

namespace Shift.API.Background;

// Dakikada bir ReminderSweep'i çalıştırır (vardiya hatırlatma, gelmeyen, unutulan çıkış).
public class ReminderWorker : BackgroundService
{
    private readonly IServiceScopeFactory _scopes;
    private readonly ILogger<ReminderWorker> _log;

    public ReminderWorker(IServiceScopeFactory scopes, ILogger<ReminderWorker> log)
    {
        _scopes = scopes;
        _log = log;
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        await Task.Delay(TimeSpan.FromSeconds(15), stoppingToken);
        using var timer = new PeriodicTimer(TimeSpan.FromMinutes(1));
        do
        {
            try
            {
                using var scope = _scopes.CreateScope();
                var db = scope.ServiceProvider.GetRequiredService<ShiftDbContext>();
                var n = await ReminderSweep.RunAsync(db, BusinessTime.Now(), stoppingToken);
                if (n > 0) _log.LogInformation("Otomatik bildirim: {Count}", n);
            }
            catch (OperationCanceledException) { }
            catch (Exception ex)
            {
                _log.LogError(ex, "Otomatik bildirim taraması hata verdi");
            }
        } while (await timer.WaitForNextTickAsync(stoppingToken));
    }
}
