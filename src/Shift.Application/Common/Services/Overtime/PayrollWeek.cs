using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;

namespace Shift.Application.Common.Services.Overtime;

// Bordro haftası (Pazartesi–Pazar) ve kapalı dönem korumaları. Tek kaynak.
public static class PayrollWeek
{
    // Günün düştüğü haftanın Pazartesi'si.
    public static DateOnly StartOf(DateOnly date) => date.AddDays(-(((int)date.DayOfWeek + 6) % 7));

    // Verilen günlerin puantajı değiştirilebilir mi? İki durumda HATA:
    //   1) gün kapalı bir dönemin içinde,
    //   2) aynı hafta ortasında başlayan SONRAKİ dönem kapalı: o dönemin fazla mesaisi bu
    //      günün saatlerine göre hesaplandı, değişiklik donmuş bordroyu sessizce bozar.
    public static async Task EnsureEditableAsync(
        IShiftDbContext db, Guid userId, IEnumerable<DateOnly> days, CancellationToken ct)
    {
        foreach (var day in days.Distinct())
        {
            var weekEnd = StartOf(day).AddDays(6);
            var locked = await db.OvertimeRecords
                .Where(o => o.UserId == userId && o.IsLocked && o.PeriodStart <= weekEnd && o.PeriodEnd >= day)
                .Select(o => new { o.PeriodStart, o.PeriodEnd })
                .ToListAsync(ct);

            if (locked.Any(o => o.PeriodStart <= day))
                throw new InvalidOperationException("Bu dönemin bordrosu kapalı. Önce kilidi açın.");
            if (locked.OrderBy(o => o.PeriodStart).FirstOrDefault() is { } next)
                throw new InvalidOperationException(
                    $"Bu gün, kapalı {next.PeriodStart:dd.MM}–{next.PeriodEnd:dd.MM} döneminin fazla mesaisini etkiliyor. Önce o dönemin kilidini açın.");
        }
    }
}
