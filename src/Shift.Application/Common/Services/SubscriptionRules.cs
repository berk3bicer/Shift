using Shift.Domain.Entities;

namespace Shift.Application.Common.Services;

public enum SubscriptionState
{
    Trial = 0,     // 30 günlük deneme
    Active = 1,    // ödenmiş dönem
    Grace = 2,     // ödeme gecikti, ek süre (tam kullanım)
    ReadOnly = 3,  // süre bitti: görülür, değiştirilemez
    Suspended = 4  // kurucu askıya aldı (salt okunur)
}

// EndsAt: bu durumun bittiği an (UTC). Salt okunurda sürenin bittiği andır.
public record SubscriptionStatus(SubscriptionState State, DateTime EndsAt, int DaysLeft)
{
    public bool CanWrite => State is SubscriptionState.Trial or SubscriptionState.Active or SubscriptionState.Grace;
}

// "Bu işletme kullanabilir mi" kararının TEK yeri. Her istekte tarihlerden hesaplanır.
public static class SubscriptionRules
{
    public const int GraceDays = 7;

    public static SubscriptionStatus Of(Tenant t, DateTime utcNow)
    {
        var end = End(t);
        if (!t.IsActive) return new(SubscriptionState.Suspended, end, 0);
        if (t.PaidUntil > utcNow) return new(SubscriptionState.Active, end, Left(end, utcNow));
        if (t.TrialEndsAt > utcNow) return new(SubscriptionState.Trial, t.TrialEndsAt, Left(t.TrialEndsAt, utcNow));
        if (t.PaidUntil is { } paid && paid.AddDays(GraceDays) > utcNow)
            return new(SubscriptionState.Grace, paid.AddDays(GraceDays), Left(paid.AddDays(GraceDays), utcNow));
        return new(SubscriptionState.ReadOnly, end, 0);
    }

    // Ek süre hariç bitiş.
    public static DateTime End(Tenant t) => t.PaidUntil > t.TrialEndsAt ? t.PaidUntil.Value : t.TrialEndsAt;

    // Gün ekler (eksi: düzeltme). Ödeyen işletmede ödenmiş dönem, denemedekinde deneme uzar;
    // süresi biten işletme bugünden başlar.
    public static void AddDays(Tenant t, int days, DateTime utcNow)
    {
        var end = End(t);
        var next = (days > 0 && end < utcNow ? utcNow : end).AddDays(days);
        if (t.PaidUntil is null) t.TrialEndsAt = next;
        else
        {
            t.PaidUntil = next;
            if (t.TrialEndsAt > next) t.TrialEndsAt = next; // eksi düzeltmede deneme tarihi önde kalmasın
        }
    }

    // Ödeme: kalan süre yanmaz, üstüne eklenir. Ek sürede ödeyen gecikilen günleri de öder;
    // salt okunura düşmüş işletme kullanamadığı günleri ödemez, bugünden başlar.
    public static DateTime AfterPayment(Tenant t, int months, DateTime utcNow)
    {
        var end = End(t);
        var late = t.PaidUntil is { } paid && end == paid && paid <= utcNow && paid.AddDays(GraceDays) > utcNow;
        return (late || end > utcNow ? end : utcNow).AddMonths(months);
    }

    private static int Left(DateTime end, DateTime utcNow) => (int)Math.Ceiling((end - utcNow).TotalDays);
}

// Fiyat yalnız şubede çalışan kişi sayısına bağlı; her pakette bütün özellikler açık.
// Yalnız yönetim ekranında (/yonetim) görünür; sitede ve işletmenin panelinde fiyat yazmaz.
public static class Pricing
{
    public record Tier(int? MaxPeople, decimal Monthly);

    public static readonly Tier[] Tiers = [new(10, 499), new(30, 999), new(null, 1799)];

    // Bir şubenin aylık ücreti.
    public static decimal MonthlyFor(int people) => Tiers.First(t => t.MaxPeople is null || people <= t.MaxPeople).Monthly;
}
