namespace Shift.Application.Common.Interfaces;

// İşletme bazında sıraya alma: aynı işletmenin iki değişikliği aynı anda çalışmaz.
public interface ITenantLock
{
    Task<T> RunAsync<T>(Func<Task<T>> work, CancellationToken ct);
}
