using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Shift.Application.Common.Services;
using Shift.Infrastructure.Background;
using Shift.Infrastructure.Persistence;

namespace Shift.API.Background;

// Dakikada bir ReminderSweep'i (vardiya hatırlatma, gelmeyen, unutulan çıkış), saatte bir
// SubscriptionReminders'ı (abonelik bitiyor e-postası) ve PriceRequestCleanup'ı (6 ayı dolan fiyat istekleri) ve CardNoteCleanup'ı (1 yılı dolan kart notları), günde bir PhotoCleanup ve DocumentCleanup'ı (kaydı olmayan fotoğraf ve belgeler) çalıştırır.
public class ReminderWorker : BackgroundService
{
    private readonly IServiceScopeFactory _scopes;
    private readonly ILogger<ReminderWorker> _log;
    private readonly IHostEnvironment _env;

    public ReminderWorker(IServiceScopeFactory scopes, ILogger<ReminderWorker> log, IHostEnvironment env)
    {
        _env = env;
        _scopes = scopes;
        _log = log;
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        await Task.Delay(TimeSpan.FromSeconds(15), stoppingToken);
        var nextSubscription = DateTime.MinValue;
        // Geliştirmede kapalı: aynı klasörü birden çok yerel veritabanı kullanabilir.
        var nextCleanup = _env.IsDevelopment() ? DateTime.MaxValue : DateTime.MinValue;
        using var timer = new PeriodicTimer(TimeSpan.FromMinutes(1));
        do
        {
            try
            {
                using var scope = _scopes.CreateScope();
                var db = scope.ServiceProvider.GetRequiredService<ShiftDbContext>();
                var n = await ReminderSweep.RunAsync(db, BusinessTime.Now(), stoppingToken);
                if (n > 0) _log.LogInformation("Otomatik bildirim: {Count}", n);

                if (DateTime.UtcNow >= nextSubscription)
                {
                    nextSubscription = DateTime.UtcNow.AddHours(1);
                    using var mailScope = _scopes.CreateScope();
                    await mailScope.ServiceProvider.GetRequiredService<SubscriptionReminders>().RunAsync(DateTime.UtcNow, stoppingToken);
                    using var requestScope = _scopes.CreateScope();
                    var requests = await requestScope.ServiceProvider.GetRequiredService<PriceRequestCleanup>().RunAsync(DateTime.UtcNow, stoppingToken);
                    if (requests > 0) _log.LogInformation("Süresi dolan fiyat isteği silindi: {Count}", requests);
                    var notes = await requestScope.ServiceProvider.GetRequiredService<CardNoteCleanup>().RunAsync(DateTime.UtcNow, stoppingToken);
                    if (notes > 0) _log.LogInformation("Süresi dolan kart notu silindi: {Count}", notes);
                }

                if (DateTime.UtcNow >= nextCleanup)
                {
                    nextCleanup = DateTime.UtcNow.AddDays(1);
                    using var photoScope = _scopes.CreateScope();
                    var removed = await photoScope.ServiceProvider.GetRequiredService<PhotoCleanup>().RunAsync(DateTime.UtcNow, stoppingToken);
                    if (removed > 0) _log.LogInformation("Kaydı olmayan fotoğraf silindi: {Count}", removed);
                    var documents = await photoScope.ServiceProvider.GetRequiredService<DocumentCleanup>().RunAsync(DateTime.UtcNow, stoppingToken);
                    if (documents > 0) _log.LogInformation("Kaydı olmayan belge dosyası silindi: {Count}", documents);
                }
            }
            catch (OperationCanceledException) { }
            catch (Exception ex)
            {
                _log.LogError(ex, "Otomatik bildirim taraması hata verdi");
            }
        } while (await timer.WaitForNextTickAsync(stoppingToken));
    }
}
