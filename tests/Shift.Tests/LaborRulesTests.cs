using Shift.Application.Common.Services;
using Shift.Application.Common.Services.Overtime;
using Shift.Domain.Entities;

namespace Shift.Tests;

// İş Kanunu plan kuralları: her sınırın tam üstü, tam kendisi ve hemen altı.
public class LaborRulesTests
{
    // 7 Eylül 2026 Pazartesi. S(gün, saat, süre): gün 0 = Pazartesi.
    private static readonly DateTime Mon = new(2026, 9, 7, 0, 0, 0, DateTimeKind.Utc);
    private static PlannedShift S(int day, double startHour, double hours)
        => new(Guid.NewGuid(), Mon.AddDays(day).AddHours(startHour), Mon.AddDays(day).AddHours(startHour + hours));

    private static List<LaborIssue> Run(params PlannedShift[] s) => LaborRules.Evaluate(s, new ClockPayRules(), 45m);
    private static bool Has(LaborRule rule, params PlannedShift[] s) => Run(s).Any(i => i.Rule == rule);

    [Theory]
    [InlineData(4, 15)]
    [InlineData(4.25, 15)]   // 4 saat çalışma + 15 dk
    [InlineData(5, 30)]
    [InlineData(8, 30)]      // 7,5 saat çalışma + 30 dk
    [InlineData(8.25, 60)]
    [InlineData(12, 60)]
    [InlineData(0, 0)]
    public void Yasal_Mola(double hours, int expected) => Assert.Equal(expected, LaborRules.MinBreakMinutes(hours * 60));

    [Theory]
    [InlineData(12, false)]    // 1 saat mola ile tam 11 saat
    [InlineData(12.25, true)]
    public void Gunluk_11_Saat(double hours, bool violates)
        => Assert.Equal(violates, Has(LaborRule.DailyLimit, S(0, 8, hours)));

    [Fact]
    public void Bolunmus_Vardiyada_Aradaki_Bosluk_Moladir_Iki_Kez_Dusulmez()
    {
        Assert.False(Has(LaborRule.DailyLimit, S(0, 8, 5), S(0, 14, 6)));      // 11 saat + 1 saat ara
        Assert.True(Has(LaborRule.DailyLimit, S(0, 8, 5), S(0, 14, 6.5)));     // 11,5 saat + 1 saat ara
    }

    [Theory]
    [InlineData(20, 8.5, false)]   // 1 saat mola ile 7,5
    [InlineData(20, 9, true)]
    [InlineData(22, 9, true)]
    [InlineData(15, 10, false)]    // tam yarısı gecede: "yarıdan çoğu" değil
    [InlineData(15.5, 10, true)]
    [InlineData(1, 10, false)]     // 01–11: 5 saat gece, tam yarı
    [InlineData(0, 10, true)]      // 00–10: 6 saat gece
    [InlineData(8, 10, false)]
    public void Gece_Calismasi(double start, double hours, bool violates)
        => Assert.Equal(violates, Has(LaborRule.NightLimit, S(0, start, hours)));

    [Fact]
    public void Gece_Vardiyasi_Ikiye_Bolunerek_Sinirdan_Kacamaz()
        => Assert.True(Has(LaborRule.NightLimit, S(0, 20, 5), S(1, 1, 5)));

    [Theory]
    [InlineData(10, false)]   // 23:00 → 10:00 = 11 saat
    [InlineData(9.75, true)]
    public void Iki_Vardiya_Arasi_11_Saat(double nextStart, bool violates)
        => Assert.Equal(violates, Has(LaborRule.RestBetween, S(0, 15, 8), S(1, nextStart, 6)));

    [Fact]
    public void Dinlenme_Azaldikca_Deger_Buyur()
    {
        var a = Run(S(0, 15, 8), S(1, 9, 6)).Single(i => i.Rule == LaborRule.RestBetween);
        var b = Run(S(0, 15, 8), S(1, 7, 6)).Single(i => i.Rule == LaborRule.RestBetween);
        Assert.True(b.Value > a.Value);
        Assert.Equal(a.Period, b.Period);
    }

    [Fact]
    public void Alti_Gun_Calisma_Serbest_Yedinci_Gun_Uyari()
    {
        var six = Enumerable.Range(0, 6).Select(d => S(d, 9, 6)).ToArray();
        Assert.False(Has(LaborRule.WeeklyRest, six));
        var seven = Enumerable.Range(0, 7).Select(d => S(d, 9, 6)).ToArray();
        var issue = Run(seven).Single(i => i.Rule == LaborRule.WeeklyRest);
        Assert.Equal([seven[6].Id], issue.MarkedIds);
        Assert.Equal(new DateOnly(2026, 9, 7), issue.Period);
    }

    [Fact]
    public void Hafta_Tatili_Takvim_Haftasina_Degil_Kayan_Yedi_Gune_Bakar()
    {
        // Çarşamba'dan sonraki Salı'ya: hiçbir takvim haftası yedi gün dolmuyor ama arada tatil yok.
        var run = Enumerable.Range(2, 7).Select(d => S(d, 9, 6)).ToArray();
        Assert.Equal(new DateOnly(2026, 9, 14), Run(run).Single(i => i.Rule == LaborRule.WeeklyRest).Period);
    }

    [Theory]
    [InlineData(15, false)]   // Cmt 15:00 çıkış → Pazar 15:00 giriş = 24 saat
    [InlineData(14.5, true)]
    public void Hafta_Tatili_Tam_24_Saat_Yeter(double sundayStart, bool violates)
        => Assert.Equal(violates, Has(LaborRule.WeeklyRest,
            [.. Enumerable.Range(0, 6).Select(d => S(d, 9, 6)), S(6, sundayStart, 4)]));

    [Fact]
    public void Uzun_Dizide_Her_Haftanin_Uyarisi_Okunan_Gecmisten_Bagimsizdir()
    {
        LaborIssue Last(int from) => LaborRules.Evaluate(
                Enumerable.Range(from, 70 - from).Select(d => S(d, 9, 5)).ToList(), new ClockPayRules(), 45m)
            .Where(i => i.Rule == LaborRule.WeeklyRest).MaxBy(i => i.Period)!;
        var (a, b) = (Last(0), Last(28));   // 70 ve 42 günlük geçmiş
        Assert.Equal((a.Period, a.Value, a.Message), (b.Period, b.Value, b.Message));
    }

    [Theory]
    [InlineData(9, false)]
    [InlineData(9.25, true)]
    public void Haftalik_45_Saat(double daily, bool over)
    {
        var issue = Run(Enumerable.Range(0, 5).Select(d => S(d, 8, daily)).ToArray()).SingleOrDefault(i => i.Rule == LaborRule.WeeklyHours);
        Assert.Equal(over, issue is not null);
        if (over) Assert.False(issue!.IsLimit);
    }

    [Fact]
    public void Haftalik_Toplam_Otomatik_Molayi_Bordro_Gibi_Duser()
    {
        var shifts = Enumerable.Range(0, 5).Select(d => S(d, 8, 9.5)).ToArray();   // 47,5 saat
        var pay = new ClockPayRules(AutoBreakAfterHours: 6, AutoBreakMinutes: 30);  // 45 saat
        Assert.DoesNotContain(LaborRules.Evaluate(shifts, pay, 45m), i => i.Rule == LaborRule.WeeklyHours);
    }

    [Fact]
    public void Bos_Liste_Uyari_Vermez() => Assert.Empty(Run());

    [Fact]
    public void Esneklik_Payi_Sinirin_Ustunu_Tam_Dakikasinda_Gosterir()
    {
        static bool Any(int tol, params PlannedShift[] s) => LaborRules.Evaluate(s, new ClockPayRules(), 45m, tol).Any(i => i.IsLimit);
        Assert.False(Any(30, S(0, 8, 12.5)));  Assert.True(Any(30, S(0, 8, 12.75)));    // günlük
        Assert.False(Any(30, S(0, 20, 9)));    Assert.True(Any(30, S(0, 20, 9.25)));    // gece
        Assert.False(Any(30, S(0, 15, 8), S(1, 9.5, 6))); Assert.True(Any(30, S(0, 15, 8), S(1, 9.25, 6)));  // dinlenme
        PlannedShift[] Week(double sunday) => [.. Enumerable.Range(0, 6).Select(d => S(d, 9, 6)), S(6, sunday, 4)];
        Assert.False(Any(30, Week(14.5)));     Assert.True(Any(30, Week(14.25)));       // hafta tatili
    }
}
