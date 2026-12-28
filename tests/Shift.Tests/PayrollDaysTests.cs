using Shift.Application.Common.Services;
using Shift.Application.Common.Services.Overtime;
using Shift.Domain.Entities;

namespace Shift.Tests;

public class PayrollDaysTests
{
    private static DateOnly D(int month, int day, int year = 2026) => new(year, month, day);

    private static WorkedDay Work(DateOnly day, int minutes = 480)
        => new(day, minutes, 0, day.ToDateTime(new(9, 0), DateTimeKind.Utc), day.ToDateTime(new(17, 0), DateTimeKind.Utc), 1);

    private static PayrollMonthDays Calc(
        DateOnly month, DayOfWeek? restDay = DayOfWeek.Sunday, PayrollBasis basis = PayrollBasis.FullMonth,
        IEnumerable<DateOnly>? worked = null, IReadOnlyCollection<LeaveDays>? leaves = null,
        IReadOnlyCollection<DateOnly>? shifts = null, DateOnly? start = null, DateOnly? lastRecord = null)
    {
        var result = PayrollDays.Calculate(new PayrollDaysInput(
            month, restDay, start, lastRecord, basis, (worked ?? []).Select(d => Work(d)).ToList(), leaves ?? [], shifts ?? []));
        // Değişmez: her gün tek yerde sayılır.
        var outside = result.Days.Count(d => d == DayStatus.Outside);
        var unset = basis == PayrollBasis.Unset ? result.BlankDays : 0;
        Assert.Equal(DateTime.DaysInMonth(month.Year, month.Month),
            result.WorkedDays + result.RestDays + result.HolidayDays + result.AnnualDays + result.SickDays
            + result.UnpaidDays + result.ExcuseDays + result.AbsentDays + result.OffDays + outside + unset);
        Assert.Equal(result.HolidayDays, result.NationalDays + result.ReligiousDays);
        return result;
    }

    private static IEnumerable<DateOnly> Range(DateOnly from, int days) => Enumerable.Range(0, days).Select(from.AddDays);

    [Theory]
    [InlineData(2027, 2, 28)]
    [InlineData(2028, 2, 29)]
    [InlineData(2026, 11, 30)]
    [InlineData(2026, 12, 31)]
    public void Ayin_her_gunu_tek_durum(int year, int month, int days)
    {
        var r = Calc(new(year, month, 1));
        Assert.Equal(days, r.Days.Count);
        Assert.True(r.RestDays >= 4);
    }

    [Fact]
    public void Ay_ortasinda_giren_ve_pasif_kisi()
    {
        var hired = Calc(D(11, 1), start: D(11, 16), worked: [D(11, 10)]);
        Assert.Equal(15, hired.Days.Count(d => d == DayStatus.Outside));
        Assert.True(hired.WorkedOutside);
        Assert.Equal(13, hired.WorkedDays);
        Assert.Equal(2, hired.RestDays);

        var left = Calc(D(11, 1), lastRecord: D(11, 10));
        Assert.Equal(20, left.Days.Count(d => d == DayStatus.Outside));
        Assert.Equal(30, Calc(D(11, 1), lastRecord: DateOnly.MinValue).Days.Count(d => d == DayStatus.Outside));
    }

    [Fact]
    public void Sabit_hafta_tatilinde_calisilirsa_haftanin_ilk_bos_gunu_dinlenmedir()
    {
        // 2–8 Kasım: Pazartesi çalışıldı, Salı boş, Pazar çalışıldı.
        var r = Calc(D(11, 1), worked: [D(11, 2), D(11, 8)]);
        Assert.Equal(DayStatus.Rest, r.Days[2]);
        Assert.Equal(DayStatus.Worked, r.Days[7]);
        Assert.Equal(DayStatus.Blank, r.Days[3]);
    }

    [Fact]
    public void Degisken_hafta_tatili_haftanin_ilk_bos_gunu_ve_ay_sinirinda_tutarli()
    {
        // 30 Kasım Pazartesi boşsa o haftanın tatili odur; 1–6 Aralık'ta ikinci tatil yazılmaz.
        var december = Calc(D(12, 1), restDay: null);
        Assert.All(Range(D(12, 1), 6), d => Assert.Equal(DayStatus.Blank, december.Days[d.Day - 1]));
        Assert.Equal(DayStatus.Rest, Calc(D(11, 1), restDay: null).Days[29]);
        // 30 Kasım çalışılmışsa tatil 1 Aralık'tır.
        Assert.Equal(DayStatus.Rest, Calc(D(12, 1), restDay: null, worked: [D(11, 30)]).Days[0]);
    }

    [Fact]
    public void Gelmedigi_gun_bos_gunden_ve_tatil_vardiyadan_once_gelir()
    {
        var r = Calc(D(11, 1), shifts: [D(11, 3), D(11, 8)]);
        Assert.Equal(DayStatus.Absent, r.Days[2]);
        Assert.Equal(DayStatus.Rest, r.Days[7]);
        Assert.Equal(1, r.AbsentDays);
    }

    [Fact]
    public void Yillik_izinde_tatil_ve_hafta_tatili_sayilmaz()
    {
        // 26 Ekim – 1 Kasım: 28 yarım, 29 tam tatil, 1 Kasım Pazar.
        var leave = new LeaveDays(D(10, 26), D(11, 1), TimeOffType.AnnualPaid);
        var r = Calc(D(10, 1), leaves: [leave]);
        Assert.Equal(DayStatus.Holiday, r.Days[28]);
        Assert.Equal(DayStatus.Annual, r.Days[27]);
        Assert.Equal(LeaveRules.CountDays(D(10, 26), D(10, 31), DayOfWeek.Sunday), r.AnnualDays);
        Assert.Equal(4.5m, r.AnnualDays);
        Assert.Equal(1.5m, r.NationalDays);
        Assert.Equal(DayStatus.Rest, Calc(D(11, 1), leaves: [leave]).Days[0]);
    }

    [Fact]
    public void Degisken_tatilde_yillik_izin_bakiye_kuraliyla_ayni()
    {
        var leave = new LeaveDays(D(11, 2), D(11, 18), TimeOffType.AnnualPaid);
        var r = Calc(D(11, 1), restDay: null, leaves: [leave]);
        Assert.Equal(LeaveRules.CountDays(leave.From, leave.To, null), r.AnnualDays);
        Assert.Equal(15m, r.AnnualDays);
        Assert.Equal(DayStatus.Rest, r.Days[7]);
        Assert.Equal(DayStatus.Rest, r.Days[14]);
    }

    [Theory]
    [InlineData(TimeOffType.Sick)]
    [InlineData(TimeOffType.Unpaid)]
    [InlineData(TimeOffType.Excuse)]
    public void Rapor_ve_diger_izinler_takvim_gunu(TimeOffType type)
    {
        var r = Calc(D(10, 1), leaves: [new(D(10, 26), D(11, 1), type)]);
        Assert.Equal(6, r.SickDays + r.UnpaidDays + r.ExcuseDays);
        Assert.Equal(0, r.HolidayDays);
    }

    [Fact]
    public void Arife_calisilmazsa_tatil_degil_uyari_var()
    {
        var r = Calc(D(3, 1), basis: PayrollBasis.Unset);
        Assert.Equal(DayStatus.Blank, r.Days[18]);             // 19 Mart arife
        Assert.Equal(DayStatus.Holiday, r.Days[19]);
        Assert.Equal(3, r.ReligiousDays);
        Assert.Contains(r.Warnings, w => w.StartsWith("19.03"));
        Assert.True(r.NeedsBasis);
    }

    [Fact]
    public void Tatilde_calisma_cetvelle_ayni_kuralla_sayilir()
    {
        var r = Calc(D(10, 1), worked: [D(10, 28), D(10, 29)]);
        Assert.Equal(2, r.HolidayWorkedDays);
        Assert.Equal(2, r.ActualDays);
    }

    [Fact]
    public void Bos_gunun_iki_anlami()
    {
        var full = Calc(D(11, 1), worked: [D(11, 2)]);
        var daily = Calc(D(11, 1), basis: PayrollBasis.WorkedDays, worked: [D(11, 2)]);
        Assert.Equal(1 + full.BlankDays, full.WorkedDays);
        Assert.Equal(0, full.AbsentDays);
        Assert.Equal(1, daily.WorkedDays);
        Assert.Equal((daily.BlankDays, 0, daily.BlankDays), (daily.OffDays, daily.AbsentDays, daily.MissingDays));
    }
}
