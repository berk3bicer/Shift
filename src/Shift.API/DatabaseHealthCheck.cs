using Microsoft.Extensions.Diagnostics.HealthChecks;
using Shift.Infrastructure.Persistence;

namespace Shift.API;

// /health: API ayakta ve veritabanına ulaşıyor mu. Barındırma servisi ve izleme bunu yoklar.
public class DatabaseHealthCheck : IHealthCheck
{
    private readonly ShiftDbContext _db;

    public DatabaseHealthCheck(ShiftDbContext db) => _db = db;

    public async Task<HealthCheckResult> CheckHealthAsync(HealthCheckContext context, CancellationToken ct = default)
        => await _db.Database.CanConnectAsync(ct)
            ? HealthCheckResult.Healthy()
            : HealthCheckResult.Unhealthy("Veritabanına ulaşılamıyor.");
}
