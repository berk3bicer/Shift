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

    // Otomatik mola GÜN başına BİR kez düşülür (aynı gün birden çok kayıt = tek mola).
    // Girdi: mola hariç ücrete esas giriş-çıkışlar (Net, AutoBreak kapalı kurallarla çağrılmış).
    // Günün toplamı eşiği aşarsa mola, o günün en uzun kaydından başlayarak düşülür.
    // Döner: her girdi için düşülecek dakika (girdi sırasıyla).
    public static int[] DailyBreaks(IReadOnlyList<(Guid UserId, DateTime In, DateTime Out)> items, ClockPayRules rules)
    {
        var result = new int[items.Count];
        if (rules.AutoBreakAfterHours <= 0 || rules.AutoBreakMinutes <= 0) return result;

        foreach (var g in items.Select((x, i) => (x, i)).GroupBy(t => (t.x.UserId, Day: DateOnly.FromDateTime(t.x.In))))
        {
            var total = g.Sum(t => (t.x.Out - t.x.In).TotalMinutes);
            if ((decimal)(total / 60.0) <= rules.AutoBreakAfterHours) continue;

            var left = Math.Min((double)rules.AutoBreakMinutes, total);
            foreach (var t in g.OrderByDescending(t => (t.x.Out - t.x.In).TotalMinutes))
            {
                var take = Math.Min(left, (t.x.Out - t.x.In).TotalMinutes);
                result[t.i] = (int)take;
                left -= take;
                if (left <= 0) break;
            }
        }
        return result;
    }

    public static double PaidMinutes(DateTime i, DateTime o, int breakMinutes)
        => Math.Max(0, (o - i).TotalMinutes - breakMinutes);

    private static DateTime RoundTo(DateTime t, int minutes)
    {
        var ticks = TimeSpan.FromMinutes(minutes).Ticks;
        return new DateTime((t.Ticks + ticks / 2) / ticks * ticks, t.Kind);
    }
}
