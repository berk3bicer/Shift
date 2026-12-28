using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Services.Overtime;
using Shift.Application.Features.Overtime.Approvals;
using Shift.Application.Features.Overtime.Close;
using Shift.Application.Features.Staff.SetRate;
using Shift.Application.Features.TimeClocks.Correct;
using Shift.Domain.Entities;
using Shift.Infrastructure.Persistence;

namespace Shift.Tests;

// Yuvarlama, otomatik mola, kişiye özel ücret, yalnız ilgili saatlere prim,
// fazla mesai onayı ve yönetici saat düzeltmesi.
public class FlexibilityRulesTests
{
    private static readonly DateTime Mon = new(2026, 6, 1, 9, 0, 0, DateTimeKind.Utc); // Pazartesi

    private static async Task<(ShiftDbContext db, Guid tenantId, Guid staffId, OvertimeSettings settings)> SetupAsync(decimal? rate = 100m)
    {
        var tenantId = Guid.NewGuid();
        var db = new ShiftDbContext(
            new DbContextOptionsBuilder<ShiftDbContext>().UseInMemoryDatabase(Guid.NewGuid().ToString()).Options,
            new FakeTenantProvider { CurrentTenantId = tenantId });
        var pos = new Position { TenantId = tenantId, Name = "Barista", HourlyRate = rate };
        var staff = new User { TenantId = tenantId, FullName = "P", Email = "p@x.com", PasswordHash = "x", PositionId = pos.Id };
        var settings = new OvertimeSettings { TenantId = tenantId, LateGraceMinutes = 0, EarlyLeaveGraceMinutes = 0, NightMultiplier = 1.5m, WeekendMultiplier = 1.5m };
        db.Positions.Add(pos); db.Users.Add(staff); db.OvertimeSettings.Add(settings);
        await db.SaveChangesAsync();
        return (db, tenantId, staff.Id, settings);
    }

    private static async Task<TimeClock> ClockAsync(ShiftDbContext db, Guid t, Guid u, DateTime cin, DateTime cout)
    {
        var tc = new TimeClock { TenantId = t, UserId = u, BranchId = Guid.NewGuid(), CheckInTime = cin, CheckOutTime = cout, Method = ClockMethod.Manual };
        db.TimeClocks.Add(tc);
        await db.SaveChangesAsync();
        return tc;
    }

    private static Task<StaffOvertimeSummary> CalcAsync(ShiftDbContext db, Guid u, DateOnly from, DateOnly to)
        => new OvertimeCalculator(db).CalculateForUserAsync(u, from, to, CancellationToken.None);

    // ── Saf yuvarlama / mola ──
    [Fact]
    public void Net_Yuvarlama_En_Yakin_Kata_Mola_Esigi_Asinca_Dusulur()
    {
        var rules = new ClockPayRules(0, 0, 15, 6m, 30);
        // 09:07 → 09:00, 17:08 → 17:15 ; süre 8,25 sa > 6 → 30 dk mola
        var (i, o, brk) = PaidTime.Net(Mon.AddMinutes(7), Mon.AddHours(8).AddMinutes(8), null, null, rules, false, false);
        Assert.Equal(Mon, i);
        Assert.Equal(Mon.AddHours(8).AddMinutes(15), o);
        Assert.Equal(30, brk);
        Assert.Equal(7.75 * 60, PaidTime.PaidMinutes(i, o, brk));
    }

    [Fact]
    public void Net_Mola_Esigin_Altinda_Dusulmez()
    {
        var (i, o, brk) = PaidTime.Net(Mon, Mon.AddHours(5), null, null, new ClockPayRules(0, 0, 0, 6m, 30), false, false);
        Assert.Equal(0, brk);
        Assert.Equal(300, PaidTime.PaidMinutes(i, o, brk));
    }

    [Fact]
    public async Task Calculator_Mola_Ve_Yuvarlama_Bordro_Saatine_Yansir()
    {
        var (db, t, u, s) = await SetupAsync();
        s.AutoBreakAfterHours = 6m; s.AutoBreakMinutes = 30; s.ClockRoundingMinutes = 15;
        await db.SaveChangesAsync();
        await ClockAsync(db, t, u, Mon.AddMinutes(4), Mon.AddHours(8).AddMinutes(6)); // 09:04–17:06 → 09:00–17:00, −30 dk
        var r = await CalcAsync(db, u, new(2026, 6, 1), new(2026, 6, 7));
        Assert.Equal(7.5m, r.TotalHours);
        Assert.Equal(750m, r.GrossAmount);
    }

    // ── Kişiye özel ücret ──
    [Fact]
    public async Task Kisiye_Ozel_Ucret_Pozisyon_Ucretinin_Yerine_Gecer()
    {
        var (db, t, u, _) = await SetupAsync(100m);
        (await db.Users.FirstAsync()).HourlyRateOverride = 150m;
        await db.SaveChangesAsync();
        await ClockAsync(db, t, u, Mon, Mon.AddHours(8));
        var r = await CalcAsync(db, u, new(2026, 6, 1), new(2026, 6, 7));
        Assert.Equal(150m, r.AppliedHourlyRate);
        Assert.Equal(1200m, r.GrossAmount);

        await new SetStaffRateHandler(db).Handle(new SetStaffRateCommand(u, null), CancellationToken.None);
        Assert.Equal(100m, (await CalcAsync(db, u, new(2026, 6, 1), new(2026, 6, 7))).AppliedHourlyRate);
    }

    // ── Yalnız ilgili saatlere prim ──
    [Fact]
    public async Task Prim_Varsayilan_Tum_Vardiyaya_Ayarla_Yalniz_Gece_Saatlerine()
    {
        var (db, t, u, s) = await SetupAsync();
        // 18:00–23:00 (5 sa); gece 20:00–06:00 → 3 saati gecede. Gece çarpanı 1.5 → prim = saat × 100 × 0.5
        s.NightStart = new TimeOnly(20, 0); s.NightEnd = new TimeOnly(6, 0);
        await db.SaveChangesAsync();
        await ClockAsync(db, t, u, Mon.AddHours(9), Mon.AddHours(14)); // 18:00–23:00
        Assert.Equal(250m, (await CalcAsync(db, u, new(2026, 6, 1), new(2026, 6, 7))).NightPremium); // 5 sa × 50

        s.PremiumOnlyAffectedHours = true;
        await db.SaveChangesAsync();
        Assert.Equal(150m, (await CalcAsync(db, u, new(2026, 6, 1), new(2026, 6, 7))).NightPremium); // 3 sa × 50
    }

    [Fact]
    public async Task Hafta_Sonu_Primi_Yalniz_Cumartesi_Pazar_Saatlerine()
    {
        var (db, t, u, s) = await SetupAsync();
        s.PremiumOnlyAffectedHours = true;
        await db.SaveChangesAsync();
        // Cuma 20:00 → Cumartesi 04:00 (8 sa); 2026-06-05 Cuma. Hafta sonu = Cmt'ye düşen 4 saat.
        var fri = new DateTime(2026, 6, 5, 20, 0, 0, DateTimeKind.Utc);
        await ClockAsync(db, t, u, fri, fri.AddHours(8));
        var r = await CalcAsync(db, u, new(2026, 6, 1), new(2026, 6, 7));
        Assert.Equal(200m, r.WeekendPremium); // 4 sa × 100 × 0.5
    }

    // ── Fazla mesai onayı ──
    private static async Task AddOvertimeWeekAsync(ShiftDbContext db, Guid t, Guid u)
    {
        for (var i = 0; i < 6; i++) // 6 gün × 9 sa = 54 sa → 9 sa fazla mesai
            await ClockAsync(db, t, u, Mon.AddDays(i), Mon.AddDays(i).AddHours(9));
    }

    [Fact]
    public async Task Onay_Zorunluyken_Onaysiz_Hafta_Donemi_Kapatamaz_Onaylaninca_Kapatir()
    {
        var (db, t, u, s) = await SetupAsync();
        s.RequireOvertimeApproval = true;
        await db.SaveChangesAsync();
        await AddOvertimeWeekAsync(db, t, u);

        var week = (await CalcAsync(db, u, new(2026, 6, 1), new(2026, 6, 7))).Weeks.Single();
        Assert.False(week.Approved);

        var cu = new FakeCurrentUserProvider { CurrentUserId = Guid.NewGuid() };
        var close = new CloseOvertimePeriodHandler(db, new OvertimeCalculator(db), cu);
        var cmd = new CloseOvertimePeriodCommand(u, new(2026, 6, 1), new(2026, 6, 7));
        await Assert.ThrowsAsync<InvalidOperationException>(() => close.Handle(cmd, CancellationToken.None));

        var approve = new SetOvertimeApprovalHandler(db, cu);
        await approve.Handle(new SetOvertimeApprovalCommand(u, new DateOnly(2026, 6, 1), true), CancellationToken.None);
        Assert.True((await CalcAsync(db, u, new(2026, 6, 1), new(2026, 6, 7))).Weeks.Single().Approved);
        await close.Handle(cmd, CancellationToken.None);

        // Kapalı dönemde onay değiştirilemez.
        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            approve.Handle(new SetOvertimeApprovalCommand(u, new DateOnly(2026, 6, 1), false), CancellationToken.None));
    }

    [Fact]
    public async Task Onay_Zorunlu_Degilse_Hafta_Onayli_Sayilir_Ve_Kapanir()
    {
        var (db, t, u, _) = await SetupAsync();
        await AddOvertimeWeekAsync(db, t, u);
        Assert.True((await CalcAsync(db, u, new(2026, 6, 1), new(2026, 6, 7))).Weeks.Single().Approved);
    }

    [Fact]
    public async Task Onay_Pazartesi_Disinda_Gecersiz()
    {
        var v = new SetOvertimeApprovalValidator();
        Assert.False((await v.ValidateAsync(new SetOvertimeApprovalCommand(Guid.NewGuid(), new DateOnly(2026, 6, 2), true))).IsValid);
        Assert.True((await v.ValidateAsync(new SetOvertimeApprovalCommand(Guid.NewGuid(), new DateOnly(2026, 6, 1), true))).IsValid);
    }

    // ── Yönetici saat düzeltmesi ──
    [Fact]
    public async Task Duzeltme_Orijinali_Saklar_Nedeni_Yazar_Unutulan_Cikisi_Kapatir()
    {
        var (db, t, u, _) = await SetupAsync();
        var tc = new TimeClock { TenantId = t, UserId = u, BranchId = Guid.NewGuid(), CheckInTime = Mon, CheckOutTime = null, Method = ClockMethod.Manual };
        db.TimeClocks.Add(tc);
        await db.SaveChangesAsync();
        var mgr = new FakeCurrentUserProvider { CurrentUserId = Guid.NewGuid() };
        var h = new CorrectTimeClockHandler(db, mgr);

        await h.Handle(new CorrectTimeClockCommand(tc.Id, Mon, Mon.AddHours(8), "Çıkış basmayı unuttu"), CancellationToken.None);
        var saved = await db.TimeClocks.FirstAsync(x => x.Id == tc.Id);
        Assert.Equal(Mon.AddHours(8), saved.CheckOutTime);
        Assert.Null(saved.OriginalCheckOutTime);              // orijinal çıkış: açıktı
        Assert.Equal(Mon, saved.OriginalCheckInTime);
        Assert.Equal("Çıkış basmayı unuttu", saved.CorrectionNote);

        // İkinci düzeltme orijinali ezmez.
        await h.Handle(new CorrectTimeClockCommand(tc.Id, Mon.AddMinutes(10), Mon.AddHours(8), "Saat düzeltildi"), CancellationToken.None);
        Assert.Equal(Mon, (await db.TimeClocks.FirstAsync(x => x.Id == tc.Id)).OriginalCheckInTime);
    }

    [Fact]
    public async Task Duzeltme_Kapali_Donemde_Ve_Cakismada_Reddedilir_Neden_Zorunlu()
    {
        var (db, t, u, _) = await SetupAsync();
        var a = await ClockAsync(db, t, u, Mon, Mon.AddHours(4));
        var b = await ClockAsync(db, t, u, Mon.AddHours(6), Mon.AddHours(8));
        var h = new CorrectTimeClockHandler(db, new FakeCurrentUserProvider { CurrentUserId = Guid.NewGuid() });

        // b'yi a ile çakışacak şekilde uzat
        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            h.Handle(new CorrectTimeClockCommand(b.Id, Mon.AddHours(3), Mon.AddHours(8), "x"), CancellationToken.None));

        db.OvertimeRecords.Add(new OvertimeRecord { TenantId = t, UserId = u, PeriodStart = new(2026, 6, 1), PeriodEnd = new(2026, 6, 30), IsLocked = true });
        await db.SaveChangesAsync();
        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            h.Handle(new CorrectTimeClockCommand(a.Id, Mon, Mon.AddHours(5), "x"), CancellationToken.None));

        var v = new CorrectTimeClockValidator();
        Assert.False((await v.ValidateAsync(new CorrectTimeClockCommand(a.Id, Mon, Mon.AddHours(1), ""))).IsValid);
        Assert.False((await v.ValidateAsync(new CorrectTimeClockCommand(a.Id, Mon, Mon.AddHours(-1), "x"))).IsValid);
    }

    // ── Mola gün başına tek ──
    [Fact]
    public void DailyBreaks_Ayni_Gun_Iki_Kayit_Tek_Mola_En_Uzundan()
    {
        var u = Guid.NewGuid();
        var rules = new ClockPayRules(0, 0, 0, 6m, 30);
        var items = new List<(Guid, DateTime, DateTime, int?)>
        {
            (u, Mon, Mon.AddHours(4), null),                       // 4 sa
            (u, Mon.AddHours(5), Mon.AddHours(9), null),           // 4 sa → toplam 8 > 6
            (u, Mon.AddDays(1), Mon.AddDays(1).AddHours(5), null), // ertesi gün 5 sa: eşik altı
        };
        var b = PaidTime.DailyBreaks(items, rules);
        Assert.Equal(30, b[0] + b[1]);
        Assert.Equal(0, b[2]);
    }

    // ── Düzeltme vardiya eşleşmesini yeniler ──
    [Fact]
    public async Task Duzeltme_Baska_Gune_Tasininca_Vardiya_Yeniden_Eslesir_Onay_Sifirlanir()
    {
        var (db, t, u, _) = await SetupAsync();
        var branch = Guid.NewGuid();
        var pos = (await db.Positions.FirstAsync()).Id;
        var day1 = new Shift.Domain.Entities.Shift { TenantId = t, UserId = u, BranchId = branch, PositionId = pos, StartTime = Mon, EndTime = Mon.AddHours(8), Status = ShiftStatus.Published };
        var day3 = new Shift.Domain.Entities.Shift { TenantId = t, UserId = u, BranchId = branch, PositionId = pos, StartTime = Mon.AddDays(2), EndTime = Mon.AddDays(2).AddHours(8), Status = ShiftStatus.Published };
        db.Shifts.AddRange(day1, day3);
        var tc = new TimeClock { TenantId = t, UserId = u, BranchId = branch, CheckInTime = Mon.AddMinutes(40), CheckOutTime = Mon.AddHours(8), Method = ClockMethod.Manual, ShiftId = day1.Id, LateApproved = true };
        db.TimeClocks.Add(tc);
        await db.SaveChangesAsync();

        var h = new CorrectTimeClockHandler(db, new FakeCurrentUserProvider { CurrentUserId = Guid.NewGuid() });
        await h.Handle(new CorrectTimeClockCommand(tc.Id, Mon.AddDays(2).AddMinutes(1), Mon.AddDays(2).AddHours(8), "Yanlış güne basılmış"), CancellationToken.None);
        var saved = await db.TimeClocks.FirstAsync(x => x.Id == tc.Id);
        Assert.Equal(day3.Id, saved.ShiftId);
        Assert.False(saved.LateApproved);
    }

    // ── Saat ücreti yalnız sahip ──
    [Fact]
    public async Task Pozisyon_Ucreti_Yonetici_Degistiremez_Sahip_Degistirir()
    {
        var (db, t, _, _) = await SetupAsync(100m);
        var pos = await db.Positions.FirstAsync();
        var h = new Shift.Application.Features.Positions.Update.UpdatePositionHandler(db);

        await Assert.ThrowsAsync<Shift.Application.Common.Exceptions.ForbiddenAccessException>(() =>
            h.Handle(new Shift.Application.Features.Positions.Update.UpdatePositionCommand(pos.Id, pos.Name, null, 200m, true, false), CancellationToken.None));
        // Ücret aynı kalıyorsa yönetici ad/renk düzenleyebilir.
        await h.Handle(new Shift.Application.Features.Positions.Update.UpdatePositionCommand(pos.Id, "Barista 2", null, 100m, true, false), CancellationToken.None);
        await h.Handle(new Shift.Application.Features.Positions.Update.UpdatePositionCommand(pos.Id, "Barista 2", null, 200m, true, true), CancellationToken.None);
        Assert.Equal(200m, (await db.Positions.FirstAsync()).HourlyRate);
    }
}
