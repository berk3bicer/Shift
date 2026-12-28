using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;

namespace Shift.Application.Common.Services.Overtime;

// Mesai hesap motoru. TimeClock kayıtlarını İş Kanunu'na göre işler.
// Saf hesap servisi: hiçbir şey yazmaz, sadece okur ve hesaplar.
public class OvertimeCalculator : IOvertimeCalculator
{
    private readonly IShiftDbContext _db;

    public OvertimeCalculator(IShiftDbContext db)
    {
        _db = db;
    }

    public async Task<StaffOvertimeSummary> CalculateForUserAsync(
        Guid userId,
        DateOnly from,
        DateOnly to,
        CancellationToken ct)
    {
        // ── 1) Ayarları oku (lazy default) ──
        // Eşik (45) ve fazla mesai çarpanı (1.5) ayardan gelir; kayıt yoksa
        // entity varsayılanları kullanılır. Calculator okur, asla yazmaz.
        var settings = await _db.OvertimeSettings.FirstOrDefaultAsync(ct);
        var threshold = settings?.WeeklyOvertimeThresholdHours ?? 45m;
        var overtimeMultiplier = settings?.OvertimeMultiplier ?? 1.5m;

        // Gece/hafta sonu çarpanları + gece penceresi. Kayıt yoksa entity varsayılanı
        // (1.0 = prim yok). 1.0 olduğunda differential (çarpan−1) sıfır → bordro değişmez.
        var nightMultiplier = settings?.NightMultiplier ?? 1.0m;
        var weekendMultiplier = settings?.WeekendMultiplier ?? 1.0m;
        var holidayMultiplier = settings?.HolidayMultiplier ?? 1.0m;
        var nightStart = settings?.NightStart ?? new TimeOnly(20, 0);
        var nightEnd = settings?.NightEnd ?? new TimeOnly(6, 0);
        var rules = ClockPayRules.From(settings);
        var requireApproval = settings?.RequireOvertimeApproval ?? false;
        var onlyAffected = settings?.PremiumOnlyAffectedHours ?? false;

        // ── 2) Personel + birincil pozisyonunun saat ücreti ──
        // PositionId null olabilir (pozisyon atanmamış); Position.HourlyRate de
        // null olabilir (ücret girilmemiş). İkisinden biri null → ücret hesabı yok.
        var user = await _db.Users
            .Where(u => u.Id == userId)
            .Select(u => new
            {
                u.FullName,
                // Kişiye özel ücret varsa pozisyon ücretinin yerine geçer.
                HourlyRate = u.HourlyRateOverride ?? (u.Position != null ? u.Position.HourlyRate : null)
            })
            .FirstOrDefaultAsync(ct);

        if (user is null)
            throw new InvalidOperationException("Personel bulunamadı.");

        // ── 3) Dönemin KAPALI TimeClock kayıtlarını çek ──
        // Haftalık eşik HAFTANIN TAMAMINA uygulanır. Dönem haftanın ortasında başlıyorsa (ay
        // sınırı) aynı haftanın önceki günleri de okunur: eşiği doldururlar ama saatleri ve
        // ücretleri bu döneme YAZILMAZ. Böylece hafta iki aya bölünse de fazla mesai kaybolmaz;
        // eşiği hangi günün saati aşırdıysa fazla mesai o günün dönemine düşer.
        var fromDt = PayrollWeek.StartOf(from).ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc);
        var toDt = to.AddDays(1).ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc); // to günü dahil

        var rawRecords = await _db.TimeClocks
            .Where(tc => tc.UserId == userId
                      && tc.CheckOutTime != null
                      && tc.CheckInTime >= fromDt
                      && tc.CheckInTime < toDt)
            .Select(tc => new
            {
                tc.Id,
                tc.CheckInTime,
                CheckOut = tc.CheckOutTime!.Value,
                tc.ShiftId,
                tc.LateApproved,
                tc.EarlyLeaveApproved,
                PaidUntil = tc.LateLeaveApproved == true ? null : tc.LateLeaveFrom
            })
            .ToListAsync(ct);

        // Tolerans + yönetici onayı: ücret, eşleşen vardiyanın saatlerine göre düzeltilir.
        // Gerçek puantaj değişmez; yalnızca bordro süresi (PaidTime) etkilenir.
        var shiftIds = rawRecords.Where(r => r.ShiftId != null).Select(r => r.ShiftId!.Value).Distinct().ToList();
        var shiftTimes = shiftIds.Count == 0
            ? new Dictionary<Guid, (DateTime Start, DateTime End)>()
            : (await _db.Shifts.Where(s => shiftIds.Contains(s.Id))
                .Select(s => new { s.Id, s.StartTime, s.EndTime }).ToListAsync(ct))
                .ToDictionary(s => s.Id, s => (s.StartTime, s.EndTime));

        // Bitmiş molalar (dönüşü onay bekleyenler de sayılır).
        var ids = rawRecords.Select(r => r.Id).ToList();
        var recorded = (await _db.ClockBreaks
                .Where(b => ids.Contains(b.TimeClockId) && b.StartTime != null && b.EndTime != null)
                .Select(b => new { b.TimeClockId, Start = b.StartTime!.Value, End = b.EndTime!.Value, b.Deduction, b.PlannedMinutes }).ToListAsync(ct))
            .SelectMany(b => PaidTime.Deducted(b.Start, b.End, b.Deduction, b.PlannedMinutes) is { } cut
                ? new[] { (b.TimeClockId, Cut: cut) } : [])
            .ToLookup(b => b.TimeClockId, b => b.Cut);

        // Önce mola HARİÇ ücrete esas saatler; mola gün başına bir kez ayrıca dağıtılır.
        var noBreakRules = rules with { AutoBreakAfterHours = 0m };
        var paidRaw = rawRecords.Select(r =>
        {
            DateTime? shiftStart = null, shiftEnd = null;
            if (r.ShiftId is { } sid && shiftTimes.TryGetValue(sid, out var t))
                (shiftStart, shiftEnd) = (t.Item1, t.Item2);
            var (paidIn, paidOut, _) = PaidTime.Net(
                r.CheckInTime, r.CheckOut, shiftStart, shiftEnd,
                noBreakRules, r.LateApproved, r.EarlyLeaveApproved, r.PaidUntil);
            return (In: paidIn, Out: paidOut, Recorded: PaidTime.RecordedMinutes(recorded[r.Id], paidIn, paidOut));
        }).ToList();
        var breaks = PaidTime.DailyBreaks(paidRaw.Select(x => (userId, x.In, x.Out, x.Recorded)).ToList(), rules);
        // Dönem üyeliği GERÇEK giriş gününe göre (tolerans/yuvarlama kaydı başka aya taşımasın).
        var allRecords = paidRaw.Select((x, i) => new
        {
            CheckInTime = x.In,
            CheckOut = x.Out,
            BreakMinutes = breaks[i],
            Day = DateOnly.FromDateTime(rawRecords[i].CheckInTime),
            ActualIn = rawRecords[i].CheckInTime,
            ActualOut = rawRecords[i].CheckOut
        }).ToList();
        var records = allRecords.Where(r => r.Day >= from).ToList();

        // Dönemden önceki günlerin aynı haftada doldurduğu saat (yalnız ilk hafta için > 0).
        var firstWeek = PayrollWeek.StartOf(from);
        var carriedHours = (decimal)allRecords.Where(r => r.Day < from)
            .Sum(r => PaidTime.PaidMinutes(r.CheckInTime, r.CheckOut, r.BreakMinutes) / 60.0);

        // ── 4) Kayıtları HAFTALARA grupla ──
        var weeklyGroups = records
            .GroupBy(r => PayrollWeek.StartOf(r.Day))
            .OrderBy(g => g.Key);

        var weeks = new List<WeeklyOvertimeBreakdown>();

        // Fazla mesai onayları (ayar açıksa). Fazla mesaisi olmayan hafta onay gerektirmez.
        var approvedWeeks = requireApproval
            ? (await _db.OvertimeApprovals.Where(a => a.UserId == userId)
                .Select(a => a.WeekStart).ToListAsync(ct)).ToHashSet()
            : new HashSet<DateOnly>();

        foreach (var group in weeklyGroups)
        {
            var totalHours = (decimal)group
                .Sum(r => PaidTime.PaidMinutes(r.CheckInTime, r.CheckOut, r.BreakMinutes) / 60.0);

            var carried = group.Key == firstWeek ? carriedHours : 0m;
            var normalHours = Math.Min(totalHours, Math.Max(0m, threshold - carried));
            var overtimeHours = totalHours - normalHours;

            weeks.Add(new WeeklyOvertimeBreakdown(
                WeekStart: group.Key,
                TotalHours: Round(totalHours),
                NormalHours: Round(normalHours),
                OvertimeHours: Round(overtimeHours),
                Approved: !requireApproval || overtimeHours <= 0 || approvedWeeks.Contains(group.Key)));
        }

        // ── 5) Dönem saat toplamları ──
        var totalNormal = Round(weeks.Sum(w => w.NormalHours));
        var totalOvertime = Round(weeks.Sum(w => w.OvertimeHours));
        var totalAll = Round(weeks.Sum(w => w.TotalHours));

        // ── 6) Gece / hafta sonu / resmi tatil prim SAATLERİ (vardiya bazında bayrak) ──
        // Karar: çarpan TÜM vardiyaya uygulanır. Bir vardiya gece penceresine bir
        // dakika bile değiyorsa o vardiyanın TÜM saatleri "gece"; check-in'i Cmt/Pzr
        // ise TÜM saatleri "hafta sonu" sayılır. Saatleri burada toplarız; primi (para)
        // ücret bilindiğinde 7. adımda hesaplarız. OT split'inden bağımsız ayrı eksen.
        // Resmi tatil: tatil gününde başlayan vardiya hafta sonu gibi TÜMÜYLE primlenir; yarım
        // günde (arife, 28 Ekim) ve tatile sarkan gece vardiyasında yalnız tatile düşen saatler.
        decimal nightHours = 0m, weekendHours = 0m, holidayHours = 0m;
        foreach (var r in records)
        {
            var hours = (decimal)PaidTime.PaidMinutes(r.CheckInTime, r.CheckOut, r.BreakMinutes) / 60m;
            // Otomatik mola, kesişim saatlerinden orantılı düşülür.
            var span = (decimal)(r.CheckOut - r.CheckInTime).TotalHours;
            var keep = span > 0 ? hours / span : 1m;

            holidayHours += !onlyAffected && HolidayCalendar.IsFullHoliday(DateOnly.FromDateTime(r.CheckInTime))
                ? hours
                : (decimal)HolidayCalendar.OverlapHours(r.CheckInTime, r.CheckOut) * keep;

            if (onlyAffected)
            {
                // Yalnız gece penceresine / hafta sonu gününe düşen saatler primlenir.
                nightHours += (decimal)NightOverlapHours(r.CheckInTime, r.CheckOut, nightStart, nightEnd) * keep;
                weekendHours += (decimal)WeekendOverlapHours(r.CheckInTime, r.CheckOut) * keep;
                continue;
            }
            if (TouchesNightWindow(r.CheckInTime, r.CheckOut, nightStart, nightEnd))
                nightHours += hours;
            if (IsWeekendShift(r.CheckInTime))
                weekendHours += hours;
        }

        // ── 7) Brüt ücret hesabı ──
        // Ücret tanımlıysa: brüt = normal×ücret + fazla×ücret×fazlaÇarpan + primler.
        // Prim (differential): primli saat × ücret × (çarpan−1); çarpan 1.0 ise prim = 0.
        // Tanımsızsa (ücret null): tüm para alanları null döner — "hesaplanamadı".
        decimal? appliedRate = user.HourlyRate;
        decimal? appliedMultiplier = null;
        decimal? nightPremium = null;
        decimal? weekendPremium = null;
        decimal? holidayPremium = null;
        decimal? grossAmount = null;

        if (appliedRate is { } rate)
        {
            appliedMultiplier = overtimeMultiplier;
            var basePay = RoundMoney(totalNormal * rate + totalOvertime * rate * overtimeMultiplier);
            nightPremium = RoundMoney(nightHours * rate * (nightMultiplier - 1m));
            weekendPremium = RoundMoney(weekendHours * rate * (weekendMultiplier - 1m));
            holidayPremium = RoundMoney(holidayHours * rate * (holidayMultiplier - 1m));
            // Gösterilen kalemlerden topla → CSV'de prim kolonları + brüt birbirini tutar.
            grossAmount = basePay + nightPremium.Value + weekendPremium.Value + holidayPremium.Value;
        }

        return new StaffOvertimeSummary(
            UserId: userId,
            UserFullName: user.FullName,
            TotalHours: totalAll,
            NormalHours: totalNormal,
            OvertimeHours: totalOvertime,
            Weeks: weeks,
            AppliedHourlyRate: appliedRate,
            OvertimeMultiplier: appliedMultiplier,
            NightPremium: nightPremium,
            WeekendPremium: weekendPremium,
            HolidayPremium: holidayPremium,
            GrossAmount: grossAmount)
        {
            Days = DaysOf(records.GroupBy(r => r.Day).OrderBy(g => g.Key).Select(g => (
                Minutes: g.Sum(r => PaidTime.PaidMinutes(r.CheckInTime, r.CheckOut, r.BreakMinutes)),
                Day: new WorkedDay(g.Key, 0, g.Sum(r => r.BreakMinutes), g.Min(r => r.ActualIn), g.Max(r => r.ActualOut), g.Count()))), totalAll)
        };
    }

    private static List<WorkedDay> DaysOf(IEnumerable<(double Minutes, WorkedDay Day)> days, decimal total)
    {
        var list = new List<WorkedDay>();
        decimal sum = 0, shown = 0;
        foreach (var (minutes, day) in days)
        {
            sum += (decimal)minutes / 60m;
            var hours = Round(sum) - shown;
            shown += hours;
            list.Add(day with { PaidMinutes = (int)Math.Round(minutes, MidpointRounding.AwayFromZero), Hours = hours });
        }
        // Toplam, haftaların yuvarlanmışından gelir; kalan yüzde bir saatler son güne yazılır.
        if (list.Count > 0) list[^1] = list[^1] with { Hours = list[^1].Hours + total - shown };
        return list;
    }

    // [in,out) ile gece aralıklarının kesişim süresi (saat).
    private static double NightOverlapHours(DateTime checkIn, DateTime checkOut, TimeOnly nightStart, TimeOnly nightEnd)
    {
        if (nightStart == nightEnd) return 0;
        double total = 0;
        for (var day = DateOnly.FromDateTime(checkIn); day <= DateOnly.FromDateTime(checkOut); day = day.AddDays(1))
            foreach (var (start, end) in NightIntervals(day, nightStart, nightEnd))
            {
                var a = start > checkIn ? start : checkIn;
                var b = end < checkOut ? end : checkOut;
                if (b > a) total += (b - a).TotalHours;
            }
        return total;
    }

    // [in,out) içinde Cumartesi/Pazar gününe düşen süre (saat).
    private static double WeekendOverlapHours(DateTime checkIn, DateTime checkOut)
    {
        double total = 0;
        for (var day = DateOnly.FromDateTime(checkIn); day <= DateOnly.FromDateTime(checkOut); day = day.AddDays(1))
        {
            if (day.DayOfWeek is not (DayOfWeek.Saturday or DayOfWeek.Sunday)) continue;
            var ds = day.ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc);
            var a = ds > checkIn ? ds : checkIn;
            var b = ds.AddDays(1) < checkOut ? ds.AddDays(1) : checkOut;
            if (b > a) total += (b - a).TotalHours;
        }
        return total;
    }

    // Check-in günü Cumartesi/Pazar mı? Karar: vardiyanın günü check-in tarihinden
    // belirlenir (gece yarısını aşan vardiyada başlangıç günü esas). Tüm vardiya
    // bu bayrağa göre primli/primsiz.
    private static bool IsWeekendShift(DateTime checkIn)
    {
        var day = DateOnly.FromDateTime(checkIn).DayOfWeek;
        return day is DayOfWeek.Saturday or DayOfWeek.Sunday;
    }

    // Vardiya [in, out) gece penceresine değiyor mu? Bir dakika bile değiyorsa true
    // (→ tüm vardiya gece sayılır). Pencere gün-içi tekrar eder ve gece yarısını
    // sarabilir (ör. 20:00–06:00). Saat-of-day duvar saati gibi okunur (UTC depolansa
    // da; tek-bölge MVP varsayımı, kod genelindeki kalıpla tutarlı).
    private static bool TouchesNightWindow(
        DateTime checkIn, DateTime checkOut, TimeOnly nightStart, TimeOnly nightEnd)
    {
        if (nightStart == nightEnd)
            return false;                                  // boş pencere → gece yok
        if (checkOut - checkIn >= TimeSpan.FromHours(24))
            return true;                                   // ≥24s vardiya pencereye kesin değer

        var firstDay = DateOnly.FromDateTime(checkIn);
        var lastDay = DateOnly.FromDateTime(checkOut);
        for (var day = firstDay; day <= lastDay; day = day.AddDays(1))
        {
            foreach (var (start, end) in NightIntervals(day, nightStart, nightEnd))
                if (checkIn < end && start < checkOut)     // [in,out) ∩ [start,end) ≠ ∅
                    return true;
        }
        return false;
    }

    // Verilen takvim günü için gece aralık(lar)ı. Sarma yoksa tek aralık; gece yarısını
    // sarıyorsa o günün AKŞAM ([start, ertesi 00:00)) ve SABAH ([00:00, end)) parçaları.
    private static IEnumerable<(DateTime start, DateTime end)> NightIntervals(
        DateOnly day, TimeOnly nightStart, TimeOnly nightEnd)
    {
        var dayStart = day.ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc);
        if (nightStart < nightEnd)
        {
            yield return (dayStart.Add(nightStart.ToTimeSpan()), dayStart.Add(nightEnd.ToTimeSpan()));
        }
        else
        {
            yield return (dayStart.Add(nightStart.ToTimeSpan()), dayStart.AddDays(1)); // akşam
            yield return (dayStart, dayStart.Add(nightEnd.ToTimeSpan()));              // sabah
        }
    }

    // Saatleri 2 ondalığa yuvarla.
    private static decimal Round(decimal hours)
        => Math.Round(hours, 2, MidpointRounding.AwayFromZero);

    // Parayı 2 ondalığa yuvarla (kuruş). Saat yuvarlamayla aynı kural ama
    // ayrı isim — niyet net olsun (biri saat, biri para).
    private static decimal RoundMoney(decimal amount)
        => Math.Round(amount, 2, MidpointRounding.AwayFromZero);
}