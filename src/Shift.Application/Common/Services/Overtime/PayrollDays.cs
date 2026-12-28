using Shift.Domain.Entities;

namespace Shift.Application.Common.Services.Overtime;

public enum DayStatus { Outside, Worked, Holiday, Rest, Annual, Sick, Unpaid, Excuse, Absent, Blank }

public record LeaveDays(DateOnly From, DateOnly To, TimeOffType Type, decimal? Deducted = null);

// Bir kişinin bir ayı için düz kayıtlar. Worked, Leaves ve ShiftDays PayrollDays.Window(Month) aralığını
// kapsar (ay sınırındaki haftanın hafta tatili tutarlı çıksın).
public record PayrollDaysInput(
    DateOnly Month,
    DayOfWeek? RestDay,
    DateOnly? StartDate,                        // User.EmploymentStartDate
    DateOnly? LastRecordDay,                    // yalnız pasif kişide: son kaydının günü (hiç yoksa MinValue)
    PayrollBasis Basis,
    IReadOnlyCollection<WorkedDay> Worked,      // StaffOvertimeSummary.Days
    IReadOnlyCollection<LeaveDays> Leaves,      // onaylı izinler
    IReadOnlyCollection<DateOnly> ShiftDays);   // yayınlanmış ve bitmiş vardiyası olan günler

// Days: ayın günleri sırayla. Kesirli alanlar yalnız yıllık izne denk gelen arife gününde 0,5 olur.
// Değişmez: Worked + Rest + Holiday + Annual + Sick + Unpaid + Excuse + Absent + Off + Outside günü
// (+ Unset ise Blank) = ayın gün sayısı.
public record PayrollMonthDays(
    PayrollBasis Basis, IReadOnlyList<DayStatus> Days,
    int WorkedDays, int RestDays, decimal HolidayDays, decimal NationalDays, decimal ReligiousDays,
    decimal AnnualDays, int SickDays, int UnpaidDays, int ExcuseDays,
    int AbsentDays,   // yalnız vardiyası olup gelmediği gün (cetvelle aynı)
    int OffDays,      // gün kadar çalışanın kaydı olmayan günü
    int HolidayWorkedDays, int ActualDays, int BlankDays, bool WorkedOutside, IReadOnlyList<string> Warnings)
{
    // WorkedOutside: işe girişten önce (ya da pasif olduktan sonra) çalışma var; günler saatlerle tutmaz.
    public int MissingDays => AbsentDays + OffDays;

    // Kaydı olmayan günün anlamı seçilmeden dosya verilmez.
    public bool NeedsBasis => Basis == PayrollBasis.Unset && BlankDays > 0;
}

// Ayın her takvim gününe tek durum. Saf hesap. Öncelik:
// Outside > Worked > izin > Holiday > Rest > Absent > Blank.
public static class PayrollDays
{
    public static (DateOnly From, DateOnly To) Window(DateOnly month)
        => (PayrollWeek.StartOf(PayrollMonth.Of(month)), PayrollWeek.StartOf(PayrollMonth.End(month)).AddDays(6));

    // Yarım gün tatilde yalnız tatil saatine sarkan çalışma sayılır (Puantaj Cetveli ile aynı kural).
    public static bool WorkedOnHoliday(WorkedDay d)
        => HolidayCalendar.StartsAt(d.Day) is { } start && d.LastOut > d.Day.ToDateTime(start, DateTimeKind.Utc);

    public static PayrollMonthDays Calculate(PayrollDaysInput input)
    {
        var (from, to) = Window(input.Month);
        var (first, last) = (PayrollMonth.Of(input.Month), PayrollMonth.End(input.Month));
        var all = Enumerable.Range(0, to.DayNumber - from.DayNumber + 1).Select(i => from.AddDays(i)).ToList();
        var worked = input.Worked.Where(w => w.PaidMinutes > 0).ToDictionary(w => w.Day);
        var shifts = input.ShiftDays.ToHashSet();
        var leaveRest = VariableLeaveRest(input);

        bool Outside(DateOnly d) => d < input.StartDate || d > input.LastRecordDay;

        // null: henüz karar yok (Rest, Absent ya da Blank olacak).
        DayStatus? Fixed(DateOnly d)
        {
            if (Outside(d)) return DayStatus.Outside;
            if (worked.ContainsKey(d)) return DayStatus.Worked;
            if (input.Leaves.FirstOrDefault(l => l.From <= d && d <= l.To) is { } leave)
            {
                if (leave.Type != TimeOffType.AnnualPaid)
                    return leave.Type switch
                    {
                        TimeOffType.Sick => DayStatus.Sick,
                        TimeOffType.Unpaid => DayStatus.Unpaid,
                        _ => DayStatus.Excuse
                    };
                if (leaveRest.Contains(d)) return DayStatus.Rest;
                // İzin bakiyesiyle aynı kural: hafta tatili ve tam gün resmî tatil izinden sayılmaz.
                if (LeaveRules.CountDays(d, d, input.RestDay) > 0) return DayStatus.Annual;
            }
            return HolidayCalendar.IsFullHoliday(d) ? DayStatus.Holiday : null;
        }

        var status = all.ToDictionary(d => d, Fixed);
        foreach (var week in all.Chunk(7))
        {
            // Sabit hafta tatili boşsa o gündür; o gün çalışılmışsa haftanın ilk boş günü. Değişkense ilk boş gün.
            DateOnly? rest = null;
            if (input.RestDay is { } day)
            {
                var own = week.First(d => d.DayOfWeek == day);
                if (status[own] is null) rest = own;
                else if (status[own] == DayStatus.Worked) rest = FirstBlank(week);
            }
            else if (!week.Any(d => status[d] == DayStatus.Rest)) rest = FirstBlank(week);

            if (rest is { } r) status[r] = DayStatus.Rest;
            foreach (var d in week)
                status[d] ??= shifts.Contains(d) ? DayStatus.Absent : DayStatus.Blank;
        }

        DateOnly? FirstBlank(DateOnly[] week)
            => week.Where(d => status[d] is null && !shifts.Contains(d)).Select(d => (DateOnly?)d).FirstOrDefault();

        var month = all.Where(d => d >= first && d <= last).ToList();
        var days = month.Select(d => status[d]!.Value).ToList();
        int Count(DayStatus s) => days.Count(x => x == s);

        decimal annual = 0, national = 0, religious = 0;
        var warnings = new List<string>();
        foreach (var d in month)
        {
            var s = status[d];
            var half = HolidayCalendar.StartsAt(d) is { } start && start != TimeOnly.MinValue;
            var holiday = s == DayStatus.Holiday ? 1m : 0m;
            if (s == DayStatus.Annual)
            {
                var value = LeaveRules.CountDays(d, d, input.RestDay);
                annual += value;
                holiday = 1 - value;   // arife: yarısı izin, yarısı tatil
            }
            if (holiday > 0)
            {
                if (HolidayCalendar.IsNational(d)) national += holiday;
                else religious += holiday;
            }
            if (half && s is DayStatus.Blank or DayStatus.Absent or DayStatus.Rest)
                warnings.Add($"{d:dd.MM} yarım gün tatil ve çalışma kaydı yok: resmî tatil sayılmadı.");
        }

        if (input.Leaves.Any(l => l is { Type: TimeOffType.AnnualPaid, Deducted: { } n } && l.From <= last && l.To >= first
                && n != LeaveRules.CountDays(l.From, l.To, input.RestDay)))
            warnings.Add("Yıllık iznin düşülen günü elle girilmiş: dosyaya takvimden hesaplanan gün yazıldı.");

        if (input.LastRecordDay is { } end && input.Leaves.Any(l => l.From <= last && l.To >= first && l.To > end))
            warnings.Add("Ayrılış gününden sonraki izin ya da rapor sayılmadı.");

        var blank = Count(DayStatus.Blank);
        return new PayrollMonthDays(
            input.Basis, days,
            Count(DayStatus.Worked) + (input.Basis == PayrollBasis.FullMonth ? blank : 0),
            Count(DayStatus.Rest), national + religious, national, religious,
            annual, Count(DayStatus.Sick), Count(DayStatus.Unpaid), Count(DayStatus.Excuse),
            Count(DayStatus.Absent), input.Basis == PayrollBasis.WorkedDays ? blank : 0,
            month.Count(d => status[d] == DayStatus.Worked && WorkedOnHoliday(worked[d])),
            Count(DayStatus.Worked), blank, worked.Keys.Any(d => d >= first && d <= last && Outside(d)), warnings);
    }

    // Hafta tatili değişkense LeaveRules.CountDays izindeki her tam 7 günlük bloktan bir gün düşer:
    // o gün bloğun son iş günüdür.
    private static HashSet<DateOnly> VariableLeaveRest(PayrollDaysInput input)
    {
        var rest = new HashSet<DateOnly>();
        if (input.RestDay is not null) return rest;
        foreach (var leave in input.Leaves.Where(l => l.Type == TimeOffType.AnnualPaid))
            for (var start = leave.From; start.AddDays(6) <= leave.To; start = start.AddDays(7))
            {
                var block = Enumerable.Range(0, 7).Select(i => start.AddDays(i)).Reverse().ToList();
                if (block.Any(d => HolidayCalendar.StartsAt(d) is null))
                    rest.Add(block.First(d => HolidayCalendar.StartsAt(d) is null));
            }
        return rest;
    }
}
