using Shift.Application.Common.Services.Overtime;
using Shift.Domain.Entities;

namespace Shift.Application.Common.Services;

public readonly record struct PlannedShift(Guid Id, DateTime Start, DateTime End)
{
    public double Minutes => Math.Max(0, (End - Start).TotalMinutes);
}

// ShiftIds: uyarıyı doğuran bütün vardiyalar. MarkedIds: çizelgede işaretlenecek, sınırı aşan vardiyalar.
// Value büyüdükçe ihlal ağırlaşır (gerekçe karşılaştırması buna dayanır).
public record LaborIssue(
    LaborRule Rule, DateOnly Period, decimal Value, string Message,
    IReadOnlyList<Guid> ShiftIds, IReadOnlyList<Guid> MarkedIds)
{
    // Haftalık eşik aşımı yasak değil (fazla mesai); diğerleri kanun sınırıdır.
    public bool IsLimit => Rule != LaborRule.WeeklyHours;

    // İşletme sıkı denetimi seçtiyse sınır aşımı gerekçe ister (LaborCompliance doldurur).
    public bool NeedsReason { get; init; }
}

// İş Kanunu 4857 plan kuralları. Saf hesap: TEK kişinin vardiyalarını alır, veritabanına dokunmaz.
// Saatler işletmenin duvar saatidir. Yıllık 270 saat puantaj istediği için LaborCompliance'tadır.
public static class LaborRules
{
    public const double DailyLimitHours = 11;
    public const double NightLimitHours = 7.5;
    public const double MinRestHours = 11;
    public const double WeeklyRestHours = 24;
    public const decimal AnnualOvertimeLimitHours = 270;

    // Daha uzun diziler bu sayıda durur; sonuç kaç günlük geçmiş okunduğuna bağlı olmasın.
    private const int MaxCountedDays = 28;

    // md. 68: 4 saate kadar 15 dk, 7,5 saate kadar 30 dk, üstü 60 dk. Mola çalışmadan sayılmadığı için
    // işyerinde geçen süreye göre en az yeten mola: 8 saat kalan 30 dk mola ile 7,5 saat çalışmış olur.
    public static int MinBreakMinutes(double presenceMinutes) => presenceMinutes switch
    {
        <= 0 => 0,
        <= 4 * 60 + 15 => 15,
        <= 7.5 * 60 + 30 => 30,
        _ => 60
    };

    public static List<LaborIssue> Evaluate(
        IEnumerable<PlannedShift> planned, ClockPayRules pay, decimal weeklyThresholdHours, int toleranceMinutes = 0)
    {
        // Esneklik payı: sınırı bundan az aşan durum gösterilmez. Fazla mesai eşiği paradır, pay almaz.
        var slack = toleranceMinutes / 60.0;
        var shifts = planned.OrderBy(s => s.Start).ThenBy(s => s.End).ToList();
        var issues = new List<LaborIssue>();
        Daily(shifts, slack, issues);
        Night(shifts, slack, issues);
        Rest(shifts, slack, issues);
        WeeklyRest(shifts, slack, issues);
        Weekly(shifts, pay, weeklyThresholdHours, issues);
        return issues;
    }

    private static void Daily(List<PlannedShift> shifts, double slack, List<LaborIssue> issues)
    {
        foreach (var day in shifts.GroupBy(s => s.Start.Date))
        {
            var hours = WorkMinutes(day.ToList()) / 60;
            if (hours <= DailyLimitHours + slack) continue;
            var ids = day.Select(s => s.Id).ToList();
            issues.Add(new(LaborRule.DailyLimit, DateOnly.FromDateTime(day.Key), Dec(hours),
                $"Günlük 11 saat limiti aşılıyor: {day.Key:dd.MM.yyyy} günü mola düşülünce {hours:0.#} saat çalışma var.", ids, ids));
        }
    }

    // Yarısından çoğu 20:00–06:00'ya düşen vardiya gece çalışmasıdır (Postalar Yön. md. 7).
    // Sırt sırta vardiyalar tek çalışma sayılır; bölerek sınır aşılamaz.
    private static void Night(List<PlannedShift> shifts, double slack, List<LaborIssue> issues)
    {
        foreach (var block in Blocks(shifts, gapHours: 1))
        {
            var night = block.Sum(s => NightMinutes(s.Start, s.End));
            if (night * 2 <= block.Sum(s => s.Minutes)) continue;
            var hours = WorkMinutes(block) / 60;
            if (hours <= NightLimitHours + slack) continue;
            var ids = block.Select(s => s.Id).ToList();
            var date = DateOnly.FromDateTime(block[0].Start);
            issues.Add(new(LaborRule.NightLimit, date, Dec(hours),
                $"Gece çalışması 7,5 saati aşıyor: {date:dd.MM.yyyy} gecesi mola düşülünce {hours:0.#} saat çalışma var.", ids, ids));
        }
    }

    // Aynı gün içindeki bölünmüş vardiya günlük sınırla denetlenir, burada aranmaz.
    private static void Rest(List<PlannedShift> shifts, double slack, List<LaborIssue> issues)
    {
        for (var i = 1; i < shifts.Count; i++)
        {
            var (prev, next) = (shifts[i - 1], shifts[i]);
            if (prev.Start.Date == next.Start.Date) continue;
            var rest = Math.Max(0, (next.Start - prev.End).TotalHours);
            if (rest >= MinRestHours - slack) continue;
            issues.Add(new(LaborRule.RestBetween, DateOnly.FromDateTime(next.Start), Dec(MinRestHours - rest),
                $"Yetersiz dinlenme: {prev.End:dd.MM HH:mm} çıkışı ile {next.Start:dd.MM HH:mm} girişi arasında {rest:0.#} saat var (en az 11 saat olmalı).",
                [prev.Id, next.Id], [next.Id]));
        }
    }

    // 24 saatlik boşluk olmadan yedinci güne uzanan çalışma dizisi = hafta tatili verilmemiş.
    // Her takvim haftası ayrı uyarıdır: aylarca süren dizide de gerekçe o haftaya yazılır.
    private static void WeeklyRest(List<PlannedShift> shifts, double slack, List<LaborIssue> issues)
    {
        foreach (var run in Blocks(shifts, gapHours: WeeklyRestHours - slack))
        {
            var first = run[0].Start.Date;
            foreach (var week in run.Where(s => (s.Start.Date - first).Days >= 6)
                         .GroupBy(s => PayrollWeek.StartOf(DateOnly.FromDateTime(s.Start))))
            {
                var last = week.Max(s => s.Start.Date);
                var days = (last - first).Days + 1;
                var since = days > MaxCountedDays ? $"{MaxCountedDays} günden uzun süredir" : $"{first:dd.MM.yyyy} ile {last:dd.MM.yyyy} arasında";
                issues.Add(new(LaborRule.WeeklyRest, week.Key, Math.Min(days, MaxCountedDays),
                    $"Hafta tatili yok: {since} kesintisiz 24 saat dinlenme kalmıyor.",
                    run.Where(s => s.Start.Date <= last && DateOnly.FromDateTime(s.Start) >= week.Key.AddDays(-6)).Select(s => s.Id).ToList(),
                    week.Select(s => s.Id).ToList()));
            }
        }
    }

    private static void Weekly(List<PlannedShift> shifts, ClockPayRules pay, decimal threshold, List<LaborIssue> issues)
    {
        // Otomatik mola kapalıyken toplam molasızdır; sayı neden yüksek görünüyor anlaşılsın.
        var note = pay.AutoBreakAfterHours > 0 && pay.AutoBreakMinutes > 0 ? "" : " Molalar düşülmedi (otomatik mola kapalı).";
        foreach (var w in WeeklyHours(shifts, pay))
        {
            if (w.Hours <= threshold) continue;
            issues.Add(new(LaborRule.WeeklyHours, w.Week, w.Hours,
                $"Haftalık {threshold:0.##} saat limiti aşılıyor: {w.Week:dd.MM.yyyy} haftası toplam {w.Hours:0.#} saat ({w.Hours - threshold:0.#} saat fazla mesai).{note}",
                w.Ids, w.Ids));
        }
    }

    // Haftalık toplam BORDRO ile aynı hesaplanır: mola yalnız ayarlarda otomatik düşülüyorsa düşülür.
    public static List<(DateOnly Week, decimal Hours, List<Guid> Ids)> WeeklyHours(
        IReadOnlyList<PlannedShift> shifts, ClockPayRules pay)
    {
        var breaks = PaidTime.DailyBreaks(shifts.Select(s => (Guid.Empty, s.Start, s.End, (int?)null)).ToList(), pay);
        return shifts.Select((s, i) => (s, Minutes: PaidTime.PaidMinutes(s.Start, s.End, breaks[i])))
            .GroupBy(x => PayrollWeek.StartOf(DateOnly.FromDateTime(x.s.Start)))
            .OrderBy(g => g.Key)
            .Select(g => (g.Key, Dec(g.Sum(x => x.Minutes) / 60), g.Select(x => x.s.Id).ToList()))
            .ToList();
    }

    // Vardiyalar arasındaki boşluk moladan sayılır; yetmeyen kısım süreden düşülür.
    private static double WorkMinutes(List<PlannedShift> shifts)
    {
        var worked = shifts.Sum(s => s.Minutes);
        var gaps = Math.Max(0, (shifts.Max(s => s.End) - shifts.Min(s => s.Start)).TotalMinutes - worked);
        return worked - Math.Max(0, MinBreakMinutes(worked) - gaps);
    }

    private static IEnumerable<List<PlannedShift>> Blocks(List<PlannedShift> shifts, double gapHours)
    {
        List<PlannedShift>? current = null;
        var end = DateTime.MinValue;
        foreach (var s in shifts)
        {
            if (current is null || (s.Start - end).TotalHours >= gapHours)
            {
                if (current is not null) yield return current;
                current = [];
                end = s.End;
            }
            current.Add(s);
            if (s.End > end) end = s.End;
        }
        if (current is not null) yield return current;
    }

    private static double NightMinutes(DateTime start, DateTime end)
    {
        double total = 0;
        for (var d = start.Date.AddDays(-1); d <= end.Date; d = d.AddDays(1))
        {
            var from = d.AddHours(20) > start ? d.AddHours(20) : start;
            var to = d.AddHours(30) < end ? d.AddHours(30) : end;
            if (to > from) total += (to - from).TotalMinutes;
        }
        return total;
    }

    private static decimal Dec(double v) => Math.Round((decimal)v, 2);
}
