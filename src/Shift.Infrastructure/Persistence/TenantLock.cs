using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;

namespace Shift.Infrastructure.Persistence;

// PostgreSQL danışma kilidi (advisory lock): işlem bitince kendiliğinden bırakılır, birden çok
// API sunucusu çalışsa da geçerlidir. İç içe isteklerde (QR okutma → giriş) dıştaki kilit yeter.
public class TenantLock : ITenantLock
{
    private readonly ShiftDbContext _db;
    private readonly ITenantProvider _tenant;

    public TenantLock(ShiftDbContext db, ITenantProvider tenant)
    {
        _db = db;
        _tenant = tenant;
    }

    public async Task<T> RunAsync<T>(Func<Task<T>> work, CancellationToken ct)
    {
        if (_tenant.GetTenantId() is not { } tenantId
            || !_db.Database.IsNpgsql()
            || _db.Database.CurrentTransaction is not null)
            return await work();

        await using var tx = await _db.Database.BeginTransactionAsync(ct);
        await _db.Database.ExecuteSqlAsync($"SET LOCAL lock_timeout = '10s'", ct);
        await _db.Database.ExecuteSqlAsync(
            $"SELECT pg_advisory_xact_lock(hashtextextended({tenantId.ToString()}, 0))", ct);
        // Kilidi beklerken veri değişmiş olabilir: yetki kontrolünde okunan kayıtlar tazelensin.
        _db.ChangeTracker.Clear();

        var result = await work();
        await tx.CommitAsync(ct);
        return result;
    }
}
