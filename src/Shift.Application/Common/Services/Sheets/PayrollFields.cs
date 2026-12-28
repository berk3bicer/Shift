using System.Text.Json.Serialization;
using Shift.Application.Common.Services.Overtime;
using Shift.Domain.Entities;

namespace Shift.Application.Common.Services.Sheets;

// Bir sütuna yazılabilecek alanlar. Gün sütunları "day:1" … "day:31". SGK günü ve eksik gün nedeni yok.
public static class PayrollFields
{
    public const string Code = "code", Name = "name", FirstName = "firstName", LastName = "lastName",
        Worked = "workedDays", Rest = "restDays", Holiday = "holidayDays", National = "nationalDays",
        Religious = "religiousDays", Annual = "annualDays", Sick = "sickDays", Unpaid = "unpaidDays",
        Excuse = "excuseDays", Absent = "absentDays", Off = "offDays", Missing = "missingDays", HolidayWorked = "holidayWorkedDays", Actual = "actualDays",
        TotalHours = "totalHours", NormalHours = "normalHours", OvertimeHours = "overtimeHours",
        Advance = "advance", Deduction = "deduction", Bonus = "bonus";

    private static readonly HashSet<string> Plain =
    [
        Code, Name, FirstName, LastName, Worked, Rest, Holiday, National, Religious, Annual, Sick, Unpaid, Excuse, Absent, Off, Missing,
        HolidayWorked, Actual, TotalHours, NormalHours, OvertimeHours, Advance, Deduction, Bonus
    ];
    public static bool Known(string? field)
        => field is not null && (Plain.Contains(field) || Enumerable.Range(1, 31).Any(d => field == Day(d)));
    public static string Day(int day) => $"day:{day}";
    public static bool IsDay(string field) => field.StartsWith("day:", StringComparison.Ordinal);
    public static bool IsMoney(string field) => field is Advance or Deduction or Bonus;
    public static bool IsIdentity(string field) => field is Code or Name or FirstName or LastName;

    // Money yalnız ücret yetkisi olana dolu gelir.
    public static IReadOnlyDictionary<string, object> Values(PayrollPerson p, DayCodes? codes)
    {
        var d = p.Days;
        var space = p.FullName.Trim().LastIndexOf(' ');
        var values = new Dictionary<string, object>
        {
            [Code] = p.Code ?? "",
            [Name] = p.FullName.Trim(),
            [FirstName] = space < 0 ? p.FullName.Trim() : p.FullName.Trim()[..space].TrimEnd(),
            [LastName] = space < 0 ? "" : p.FullName.Trim()[(space + 1)..],
            [Worked] = d.WorkedDays, [Rest] = d.RestDays, [Holiday] = d.HolidayDays, [National] = d.NationalDays,
            [Religious] = d.ReligiousDays, [Annual] = d.AnnualDays, [Sick] = d.SickDays, [Unpaid] = d.UnpaidDays,
            [Excuse] = d.ExcuseDays, [Absent] = d.AbsentDays, [Off] = d.OffDays, [Missing] = d.MissingDays, [HolidayWorked] = d.HolidayWorkedDays, [Actual] = d.ActualDays,
            [TotalHours] = p.TotalHours, [NormalHours] = p.NormalHours, [OvertimeHours] = p.OvertimeHours
        };
        if (p.Money is { } m)
            (values[Advance], values[Deduction], values[Bonus]) = (m.Advance, m.Deduction, m.Bonus);
        if (codes is not null)
            for (var day = 1; day <= 31; day++)
                values[Day(day)] = day <= d.Days.Count ? codes.For(d.Days[day - 1], d.Basis) : "";
        return values;
    }
}

public record PayrollPerson(
    Guid UserId, string FullName, string? Code, PayrollMonthDays Days,
    decimal TotalHours, decimal NormalHours, decimal OvertimeHours, PayTotals? Money = null);

// Gün sütunlarına yazılan 10 harf. Blank: aylık maaşlının, Off: gün kadar çalışanın kaydı olmayan günü.
public record DayCodes(
    string Worked, string Rest, string Holiday, string Annual, string Sick, string Excuse, string Unpaid, string Absent, string Blank, string Off)
{
    public static readonly DayCodes Luca = new("N", "H", "T", "S", "R", "İ", "E", "E", "N", "E");

    [JsonIgnore]
    public bool Complete => new[] { Worked, Rest, Holiday, Annual, Sick, Excuse, Unpaid, Absent, Blank, Off }
        .All(c => !string.IsNullOrWhiteSpace(c) && c.Length <= 10);

    public string For(DayStatus status, PayrollBasis basis) => status switch
    {
        DayStatus.Worked => Worked,
        DayStatus.Rest => Rest,
        DayStatus.Holiday => Holiday,
        DayStatus.Annual => Annual,
        DayStatus.Sick => Sick,
        DayStatus.Excuse => Excuse,
        DayStatus.Unpaid => Unpaid,
        DayStatus.Absent => Absent,
        DayStatus.Blank => basis switch { PayrollBasis.FullMonth => Blank, PayrollBasis.WorkedDays => Off, _ => "" },
        _ => ""
    };
}

// Müşavirin programındaki personel numarası. TC kimlik no istenmez ve saklanmaz.
public static class PayrollCodes
{
    public const int MaxLength = 30;
    public const string TcknMessage = "TC kimlik numarası yazma, programdaki personel numarasını yaz.";

    public static bool IsTckn(string? code)
    {
        var s = code?.Replace(" ", "") ?? "";
        if (s.Length != 11 || s[0] == '0' || !s.All(char.IsAsciiDigit)) return false;
        var d = s.Select(c => c - '0').ToArray();
        var odd = d[0] + d[2] + d[4] + d[6] + d[8];
        var even = d[1] + d[3] + d[5] + d[7];
        return ((odd * 7 - even) % 10 + 10) % 10 == d[9] && d.Take(10).Sum() % 10 == d[10];
    }
}
