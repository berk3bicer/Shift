using Shift.Domain.Entities;

namespace Shift.Application.Common.Services.Overtime;

// Ücret kuralları (ayarlardan). Kayıt yoksa varsayılanlar: tolerans 5/5, yuvarlama ve mola yok.
public record ClockPayRules(
    int LateGraceMinutes = 5,
    int EarlyLeaveGraceMinutes = 5,
    int RoundingMinutes = 0,
    decimal AutoBreakAfterHours = 0m,
    int AutoBreakMinutes = 0)
{
    public static ClockPayRules From(Shift.Domain.Entities.OvertimeSettings? s) => s is null
        ? new ClockPayRules()
        : new ClockPayRules(s.LateGraceMinutes, s.EarlyLeaveGraceMinutes, s.ClockRoundingMinutes,
            s.AutoBreakAfterHours, s.AutoBreakMinutes);
}

// Sayılan süreyi değiştiren tek adım. Rounding eksi de artı da olabilir.
public enum PaidStepKind { LateLeave = 0, LateIn = 1, EarlyLeave = 2, Rounding = 3, Break = 4, AutoBreak = 5 }
public record PaidStep(PaidStepKind Kind, int Minutes);

// Ücretlendirilecek giriş-çıkışı bulur. Gerçek saatler değişmez (puantaj kanıtı);
// yalnızca BORDRO için sırayla: tolerans/onay → yuvarlama → otomatik mola.
//   • geç giriş  ≤ tolerans VEYA yönetici onaylı → ücret vardiya başlangıcından
//   • erken çıkış ≤ tolerans VEYA yönetici onaylı → ücret vardiya bitişine kadar
//   • geç çıkış onaylanmadıysa (paidUntil) → ücret planın bittiği ana kadar
//   • yuvarlama: giriş ve çıkış en yakın N dakikaya
//   • mola: ücrete esas süre eşiği aşarsa N dakika düşülür
// Vardiya yoksa (plansız giriş) tolerans/onay yok; yuvarlama ve mola yine uygulanır.
public static class PaidTime
{
    public static (DateTime In, DateTime Out) Compute(
        DateTime checkIn, DateTime checkOut,
        DateTime? shiftStart, DateTime? shiftEnd,
        int lateGraceMinutes, int earlyLeaveGraceMinutes,
        bool lateApproved, bool earlyLeaveApproved, DateTime? paidUntil = null)
    {
        if (paidUntil is { } until && until < checkOut)
            checkOut = until > checkIn ? until : checkIn;

        var paidIn = checkIn;
        var paidOut = checkOut;

        if (shiftStart is { } start && checkIn > start
            && (lateApproved || checkIn - start <= TimeSpan.FromMinutes(lateGraceMinutes)))
            paidIn = start;

        if (shiftEnd is { } end && checkOut < end
            && (earlyLeaveApproved || end - checkOut <= TimeSpan.FromMinutes(earlyLeaveGraceMinutes)))
            paidOut = end;

        // Vardiya dışı garip eşleşmede süre negatife düşmesin.
        return paidOut > paidIn ? (paidIn, paidOut) : (checkIn, checkOut);
    }

    // Tam hat: tolerans/onay → yuvarlama → mola. Mola, süreden düşülür (saatler değişmez).
    public static (DateTime In, DateTime Out, int BreakMinutes) Net(
        DateTime checkIn, DateTime checkOut,
        DateTime? shiftStart, DateTime? shiftEnd,
        ClockPayRules rules, bool lateApproved, bool earlyLeaveApproved, DateTime? paidUntil = null)
    {
        var (pi, po) = Compute(checkIn, checkOut, shiftStart, shiftEnd,
            rules.LateGraceMinutes, rules.EarlyLeaveGraceMinutes, lateApproved, earlyLeaveApproved, paidUntil);

        if (rules.RoundingMinutes > 0)
        {
            var ri = RoundTo(pi, rules.RoundingMinutes);
            var ro = RoundTo(po, rules.RoundingMinutes);
            if (ro > ri) (pi, po) = (ri, ro);
        }

        var breakMin = 0;
        if (rules.AutoBreakAfterHours > 0 && rules.AutoBreakMinutes > 0
            && (decimal)(po - pi).TotalHours > rules.AutoBreakAfterHours)
            breakMin = Math.Min(rules.AutoBreakMinutes, (int)(po - pi).TotalMinutes);

        return (pi, po, breakMin);
    }

    // Molanın ücretten düşülen dilimi: tamamı, hiçbiri ya da planlanan süreyi aşan kısım. Yoksa null.
    public static (DateTime Start, DateTime End)? Deducted(DateTime start, DateTime end, BreakDeduction deduction, int plannedMinutes)
    {
        var from = deduction == BreakDeduction.Over ? start.AddMinutes(plannedMinutes) : start;
        return deduction != BreakDeduction.None && end > from ? (from, end) : null;
    }

    public static (DateTime Start, DateTime End)? Deducted(ClockBreak b)
        => b.StartTime is { } s && b.EndTime is { } e ? Deducted(s, e, b.Deduction, b.PlannedMinutes) : null;

    // Verilen (düşülecek) dilimlerin ücrete esas aralığa düşen kısmı, tam dakikaya aşağı. Dilim yoksa null.
    public static int? RecordedMinutes(IEnumerable<(DateTime Start, DateTime End)> breaks, DateTime paidIn, DateTime paidOut)
    {
        long ticks = 0;
        var any = false;
        foreach (var (start, end) in breaks)
        {
            any = true;
            var from = start > paidIn ? start : paidIn;
            var to = end < paidOut ? end : paidOut;
            if (to > from) ticks += (to - from).Ticks;
        }
        return any ? (int)(ticks / TimeSpan.TicksPerMinute) : null;
    }

    // Düşülecek mola, kişi+gün başına: kayıtlı molaların düşülen kısmı (Deducted) ile otomatik molanın
    // büyüğü. Önce her kayda kendi molası; otomatik daha büyükse aradaki fark, o günün en uzun kaydından
    // başlayarak ve kaydın kalan süresini aşmadan. Otomatik eşiğine mola düşülmemiş süreyle bakılır.
    // Girdi: günün bütün kayıtlarının mola hariç ücrete esas giriş-çıkışları (Net, AutoBreak kapalı kurallarla)
    // + kaydın kayıtlı molalarından düşülecek dakika. Döner: her girdi için düşülecek dakika (girdi sırasıyla).
    public static int[] DailyBreaks(IReadOnlyList<(Guid UserId, DateTime In, DateTime Out, int? Recorded)> items, ClockPayRules rules)
    {
        var result = new int[items.Count];
        foreach (var g in items.Select((x, i) => (x, i)).GroupBy(t => (t.x.UserId, Day: DateOnly.FromDateTime(t.x.In))))
        {
            foreach (var t in g) result[t.i] = t.x.Recorded ?? 0;
            if (rules.AutoBreakAfterHours <= 0 || rules.AutoBreakMinutes <= 0) continue;

            var total = g.Sum(t => (t.x.Out - t.x.In).TotalMinutes);
            if ((decimal)(total / 60.0) <= rules.AutoBreakAfterHours) continue;

            var left = Math.Min((double)rules.AutoBreakMinutes, total) - g.Sum(t => result[t.i]);
            foreach (var t in g.OrderByDescending(t => (t.x.Out - t.x.In).TotalMinutes))
            {
                if (left <= 0) break;
                var take = Math.Min(left, (t.x.Out - t.x.In).TotalMinutes - result[t.i]);
                if (take <= 0) continue;
                result[t.i] += (int)take;
                left -= take;
            }
        }
        return result;
    }

    // Gerçek süreden sayılan süreye giden adımlar. Etkisi olmayan adım yazılmaz; ötekiler bire bir toplanır
    // (yuvarlama her adımda birikimli süreden alınır). paid: Net'in molasız sonucu; breakMinutes: gün hesabından düşen,
    // recorded: bunun kayıtlı molalardan gelen kısmı, kalanı otomatik moladır.
    public static IReadOnlyList<PaidStep> Steps(DateTime checkIn, DateTime checkOut, DateTime? shiftStart, DateTime? shiftEnd,
        ClockPayRules rules, bool lateApproved, bool earlyLeaveApproved, DateTime? paidUntil,
        (DateTime In, DateTime Out) paid, int breakMinutes, int recorded)
    {
        var cut = paidUntil is { } until && until < checkOut ? (until > checkIn ? until : checkIn) : checkOut;
        var (i, o) = Compute(checkIn, checkOut, shiftStart, shiftEnd, rules.LateGraceMinutes, rules.EarlyLeaveGraceMinutes,
            lateApproved, earlyLeaveApproved, paidUntil);
        var steps = new List<PaidStep>();
        double sofar = (checkOut - checkIn).TotalMinutes;
        void Add(PaidStepKind kind, double next)
        {
            next = Math.Max(0, next);
            var minutes = Whole(next) - Whole(sofar);
            if (minutes != 0) steps.Add(new(kind, minutes));
            sofar = next;
        }
        Add(PaidStepKind.LateLeave, (cut - checkIn).TotalMinutes);
        Add(PaidStepKind.LateIn, (cut - i).TotalMinutes);
        Add(PaidStepKind.EarlyLeave, (o - i).TotalMinutes);
        Add(PaidStepKind.Rounding, (paid.Out - paid.In).TotalMinutes);
        Add(PaidStepKind.Break, sofar - Math.Min(recorded, breakMinutes));
        Add(PaidStepKind.AutoBreak, sofar - Math.Max(0, breakMinutes - recorded));
        return steps;
    }

    private static int Whole(double minutes) => (int)Math.Floor(minutes + 0.5);

    public static double PaidMinutes(DateTime i, DateTime o, int breakMinutes)
        => Math.Max(0, (o - i).TotalMinutes - breakMinutes);

    private static DateTime RoundTo(DateTime t, int minutes)
    {
        var ticks = TimeSpan.FromMinutes(minutes).Ticks;
        return new DateTime((t.Ticks + ticks / 2) / ticks * ticks, t.Kind);
    }
}
