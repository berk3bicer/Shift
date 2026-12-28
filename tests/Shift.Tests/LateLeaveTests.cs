using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Services;
using Shift.Application.Common.Services.Overtime;
using Shift.Application.Features.Overtime.Close;
using Shift.Application.Features.OvertimeSettings.Update;
using Shift.Application.Features.TimeClocks;
using Shift.Application.Features.TimeClocks.ClockOut;
using Shift.Application.Features.TimeClocks.Correct;
using Shift.Application.Features.TimeClocks.Decide;
using Shift.Application.Features.TimeClocks.List;
using Shift.Domain.Entities;
using Shift.Infrastructure.Persistence;
using ShiftEntity = Shift.Domain.Entities.Shift;

namespace Shift.Tests;

// Vardiyasından geç çıkanın vardiya sonrası süresi: karar, ücret, dönem kapanışı.
public class LateLeaveTests
{
    private readonly Guid _t = Guid.NewGuid();
    private readonly ShiftDbContext _db;
    private readonly FakeCurrentUserProvider _cu = new();
    private readonly Dictionary<string, Guid> _id = new();
    private readonly Branch _branch;
    private readonly DateTime _now = BusinessTime.Now();

    public LateLeaveTests()
    {
        _db = new ShiftDbContext(new DbContextOptionsBuilder<ShiftDbContext>().UseInMemoryDatabase(Guid.NewGuid().ToString()).Options,
            new FakeTenantProvider { CurrentTenantId = _t });
        var tenant = new Tenant { Id = _t, Name = "Kafe" };
        _branch = new Branch { TenantId = _t, Tenant = tenant, Name = "Merkez" };
        _db.AddRange(tenant, _branch); // ayar kaydı yok: varsayılanlar geçerli
        foreach (var (name, type) in new[] { ("sahip", RoleType.Owner), ("mudur", RoleType.Manager), ("elif", RoleType.Staff) })
        {
            var role = new Role { Type = type, Name = name };
            var u = new User { TenantId = _t, FullName = name, Email = name + "@x.com", PasswordHash = "x", IsActive = true, HourlyRateOverride = 100 };
            _db.AddRange(role, u, new UserRole { TenantId = _t, UserId = u.Id, Role = role });
            if (type != RoleType.Owner) _db.Add(new UserBranch { TenantId = _t, UserId = u.Id, BranchId = _branch.Id });
            _id[name] = u.Id;
        }
        _db.SaveChanges();
    }

    private FakeCurrentUserProvider As(string who) { _cu.CurrentUserId = _id[who]; return _cu; }

    private ShiftEntity Plan(string who, DateTime start, DateTime end)
    {
        var s = new ShiftEntity { TenantId = _t, BranchId = _branch.Id, PositionId = Guid.NewGuid(), UserId = _id[who], StartTime = start, EndTime = end, Status = ShiftStatus.Published };
        _db.Add(s);
        return s;
    }

    // İçerideki kişi: vardiyası bitiminden "late" dakika geçmiş, vardiya 8 saat sürmüş.
    private async Task<TimeClock> Inside(string who, int late, bool pending = false)
    {
        var end = _now.AddMinutes(-late);
        var s = Plan(who, end.AddHours(-8), end);
        var t = new TimeClock { TenantId = _t, UserId = _id[who], BranchId = _branch.Id, CheckInTime = end.AddHours(-8), Method = ClockMethod.QR, ShiftId = s.Id, CheckInPending = pending };
        _db.Add(t);
        await _db.SaveChangesAsync();
        return t;
    }

    private Task<ClockOutResult> Out(string who, bool request = false)
        => new ClockOutHandler(_db, As(who), new FakeClockQrService()).Handle(new(request ? null : "ok", request), default);
    private Task Decide(TimeClock t, bool approve, string? note = null, bool change = false)
        => new DecideClockRequestHandler(_db, As("mudur")).Handle(new(t.Id, approve, note, change), default);
    private Task Correct(TimeClock t, DateTime from, DateTime? to)
        => new CorrectTimeClockHandler(_db, As("mudur")).Handle(new(t.Id, from, to, "Düzeltme"), default);
    private Task<List<Notification>> Sent(NotificationType type) => _db.Notifications.Where(n => n.Type == type).ToListAsync();
    private async Task<List<TimeClockDto>> List(bool pending = false)
        => [.. await new ListTimeClocksHandler(_db, As("sahip")).Handle(new(false, _branch.Id, null, null, PendingOnly: pending), default)];
    private async Task<int> Paid() => (int)Math.Round((await List()).Single().PaidMinutes!.Value);

    [Fact]
    public async Task Gec_Cikis_Bekler_Onaylanana_Kadar_Vardiya_Sonrasi_Ucrete_Girmez()
    {
        var t = await Inside("elif", 45);
        Assert.Equal(45, (await Out("elif")).LateLeaveMinutes);

        Assert.Equal((_now.AddMinutes(-45), (bool?)null), (t.LateLeaveFrom, t.LateLeaveApproved));
        Assert.Equal(480, await Paid());
        Assert.Single(await List(pending: true));
        var sent = await Sent(NotificationType.LateLeft);
        Assert.Equal(new[] { _id["mudur"] }, sent.Select(n => n.UserId));
        Assert.All(sent, n => Assert.Matches(@"^elif \d\d:\d\d biten vardiyasından 45 dakika geç çıktı\. Onaylarsan bu süre ücrete girer\.$", n.Message));

        await Decide(t, true);
        Assert.Equal((true, _id["mudur"]), (t.LateLeaveApproved, t.ApprovedByUserId));
        Assert.Equal(525, await Paid());
        Assert.Empty(await List(pending: true));
        Assert.EndsWith("Vardiyandan sonraki 45 dakika ücretine giriyor.", Assert.Single(await Sent(NotificationType.LateLeaveDecided)).Message);
        await Assert.ThrowsAsync<InvalidOperationException>(() => Decide(t, false, "Eski ekran")); // ikinci karar bilerek verilir

        await Decide(t, false, " Sohbet için kaldı ", change: true);
        Assert.Equal((false, "Sohbet için kaldı"), (t.LateLeaveApproved, t.LateLeaveNote));
        Assert.Equal(480, await Paid());
        Assert.Contains(await Sent(NotificationType.LateLeaveDecided), n => n.Message.EndsWith("ücretine eklenmedi. Neden: Sohbet için kaldı"));
        Assert.Equal(_now.Ticks, t.CheckOutTime!.Value.Ticks, TimeSpan.TicksPerMinute); // gerçek saat hiç değişmez
    }

    [Theory]
    [InlineData(-30, false)] // erken çıktı
    [InlineData(5, false)]
    [InlineData(15, false)]  // payın son dakikası
    [InlineData(16, true)]
    public async Task On_Bes_Dakikaya_Kadar_Onaya_Dusmez_Ve_Tamami_Odenir(int late, bool waits)
    {
        var t = await Inside("elif", late);
        Assert.Equal(waits ? late : null, (await Out("elif")).LateLeaveMinutes);
        Assert.Equal(waits, t.LateLeaveFrom is not null);
        if (late is 5 or 15) Assert.Equal(480 + late, await Paid());
    }

    [Fact]
    public async Task Kapaliyken_Vardiyasizken_Ve_Sahipte_Beklemez_Yoneticininki_Sahibe_Yalniz_Secerse_Gider()
    {
        await Inside("sahip", 90);
        await Out("sahip");
        var free = new TimeClock { TenantId = _t, UserId = _id["elif"], BranchId = _branch.Id, CheckInTime = _now.AddHours(-3), Method = ClockMethod.QR };
        _db.Add(free);
        await _db.SaveChangesAsync();
        await Out("elif");
        Assert.All(await _db.TimeClocks.ToListAsync(), t => Assert.Null(t.LateLeaveFrom));

        var quiet = await Inside("mudur", 90);
        await Out("mudur");
        Assert.NotNull(quiet.LateLeaveFrom);                    // süre yine onay bekler
        Assert.Empty(await Sent(NotificationType.LateLeft));    // ama sahip günlük işi yürütmüyor
        (await _db.Users.SingleAsync(u => u.Id == _id["sahip"])).RunsDailyWork = true;
        await _db.SaveChangesAsync();
        quiet.CheckInTime = quiet.CheckInTime.AddDays(-2);
        quiet.CheckOutTime = quiet.CheckOutTime!.Value.AddDays(-2);
        await Inside("mudur", 90);
        await Out("mudur");
        var sent = Assert.Single(await Sent(NotificationType.LateLeft));
        Assert.Equal(_id["sahip"], sent.UserId);
        Assert.Contains("1 saat 30 dakika", sent.Message);

        _db.Add(new OvertimeSettings { TenantId = _t, RequireLateLeaveApproval = false });
        await _db.SaveChangesAsync();
        var off = await Inside("elif", 90);
        await Out("elif");
        Assert.Null(off.LateLeaveFrom);
    }

    [Fact]
    public async Task Art_Arda_Vardiyalar_Tek_Plan_Sayilir_Ertesi_Gunun_Vardiyasi_Unutulan_Cikisi_Ortmez()
    {
        var t = await Inside("elif", 300);                                  // ilk vardiya 5 saat önce bitti
        Plan("elif", _now.AddMinutes(-270), _now.AddMinutes(-10));          // yarım saat arayla ikincisi
        await _db.SaveChangesAsync();
        await Out("elif");
        Assert.Null(t.LateLeaveFrom);

        var forgot = await Inside("mudur", 900);
        Plan("mudur", _now.AddMinutes(-5), _now.AddHours(8));               // ertesi gün işe gelince okuttu, çıkış yazıldı
        await _db.SaveChangesAsync();
        await Out("mudur");
        Assert.Equal(_now.AddMinutes(-900), forgot.LateLeaveFrom);
    }

    [Fact]
    public async Task Kodsuz_Gec_Cikista_Tek_Bildirim_Tek_Karar_Olur()
    {
        var t = await Inside("elif", 45);
        await Out("elif", request: true);
        Assert.True(t is { CheckOutPending: true, LateLeaveFrom: not null });
        Assert.Empty(await Sent(NotificationType.LateLeft));
        Assert.All(await Sent(NotificationType.ClockRequested), n => Assert.Matches(@"Vardiyası \d\d:\d\d bitiyordu, 45 dakika geç\. Onayını bekliyor\.$", n.Message));

        await Decide(t, true);
        Assert.True(t is { CheckOutPending: false, LateLeaveApproved: true });
        Assert.EndsWith("çıkışın onaylandı. Vardiyandan sonraki 45 dakika ücretine giriyor.", Assert.Single(await Sent(NotificationType.ClockRequestDecided)).Message);

        // Çıkış saati kabul edilir ama fazla süre eklenmez.
        var m = await Inside("mudur", 45);
        await Out("mudur", request: true);
        await Decide(m, false, "Beklemesine gerek yoktu");
        Assert.True(m is { CheckOutPending: false, LateLeaveApproved: false, RejectedAt: null });
    }

    [Fact]
    public async Task Reddedilen_Giriste_Gec_Cikis_Karari_Da_Kalmaz()
    {
        var t = await Inside("elif", 45, pending: true);
        await Out("elif");
        await Decide(t, false, "Şubede değildi");
        Assert.True(t is { RejectedAt: not null, LateLeaveFrom: null, LateLeaveApproved: null });
        Assert.Empty(await Sent(NotificationType.LateLeaveDecided));
    }

    [Fact]
    public async Task Cikisi_Yonetici_Yazarsa_Karar_Verilmistir_Yalniz_Girisi_Duzeltmek_Onay_Degildir()
    {
        var t = await Inside("elif", 45);
        await Out("elif");
        var minute = t.CheckOutTime!.Value.AddTicks(-(t.CheckOutTime.Value.Ticks % TimeSpan.TicksPerMinute)); // form saniyeyi bilmez

        await Correct(t, t.CheckInTime.AddMinutes(10), minute);
        Assert.True(t is { LateLeaveFrom: not null, LateLeaveApproved: null });

        await Correct(t, t.CheckInTime, minute.AddMinutes(-15)); // 30 dakika geç: saati yönetici yazdı
        Assert.Null(t.LateLeaveFrom);
        Assert.Empty(await List(pending: true));
        Assert.Equal((int)(t.CheckOutTime!.Value - t.CheckInTime).TotalMinutes, await Paid(), 1.0);
    }

    [Fact]
    public async Task Karar_Beklerken_Donem_Kapanmaz_Kuraldan_Onceki_Kayit_Degismez()
    {
        var day = new DateTime(2026, 6, 1, 9, 0, 0, DateTimeKind.Utc);
        TimeClock Row(int d, DateTime? from) => new() { TenantId = _t, UserId = _id["elif"], BranchId = _branch.Id, CheckInTime = day.AddDays(d), CheckOutTime = day.AddDays(d).AddHours(9), Method = ClockMethod.QR, ShiftId = Plan("elif", day.AddDays(d), day.AddDays(d).AddHours(8)).Id, LateLeaveFrom = from };
        var waiting = Row(0, day.AddHours(8));
        _db.AddRange(waiting, Row(1, null));
        await _db.SaveChangesAsync();
        async Task<decimal> Hours() => (await new OvertimeCalculator(_db).CalculateForUserAsync(_id["elif"], new(2026, 6, 1), new(2026, 6, 7), default)).TotalHours;
        Task Close() => new CloseOvertimePeriodHandler(_db, new OvertimeCalculator(_db), As("sahip")).Handle(new(_id["elif"], new(2026, 6, 1), new(2026, 6, 7)), default);

        Assert.Equal(17m, await Hours()); // 8 + eski kaydın 9 saati
        Assert.Contains("01.06", (await Assert.ThrowsAsync<InvalidOperationException>(Close)).Message);
        await Decide(waiting, true);
        Assert.Equal(18m, await Hours());
        await Close();
        await Assert.ThrowsAnyAsync<Exception>(() => Decide(waiting, false, "Geç kaldı", change: true)); // dönem kapandı
        Assert.True(waiting.LateLeaveApproved);
    }

    [Fact]
    public void Ucret_Hesabi_Plan_Bitiminde_Durur()
    {
        var start = new DateTime(2026, 6, 1, 9, 0, 0, DateTimeKind.Utc);
        var end = start.AddHours(8);
        var rules = new ClockPayRules(RoundingMinutes: 15);
        Assert.Equal((start, end, 0), PaidTime.Net(start, end.AddMinutes(50), start, end, rules, false, false, end));
        Assert.Equal((start, end.AddMinutes(45), 0), PaidTime.Net(start, end.AddMinutes(50), start, end, rules, false, false));
        // Giriş planın bitiminden sonraya düzeltilmişse sınır süreyi geri açmaz.
        var (i, o, _) = PaidTime.Net(end.AddMinutes(5), end.AddMinutes(50), start, end, new ClockPayRules(), false, false, end);
        Assert.Equal(TimeSpan.Zero, o - i);
    }

    [Fact]
    public void Ayar_Bastan_Acik_Eski_Panel_Kurali_Kapatmaz_Pay_Sinirli()
    {
        Assert.True(new OvertimeSettings() is { RequireLateLeaveApproval: true, LateLeaveGraceMinutes: 15 });
        const string old = """{"weeklyOvertimeThresholdHours":45,"overtimeMultiplier":1.5,"nightMultiplier":1,"nightStart":"20:00","nightEnd":"06:00","weekendMultiplier":1,"holidayMultiplier":1,"lateGraceMinutes":5,"earlyLeaveGraceMinutes":5,"requireQrClock":true,"clockRoundingMinutes":0,"autoBreakAfterHours":0,"autoBreakMinutes":30,"requireOvertimeApproval":false,"premiumOnlyAffectedHours":false}""";
        var cmd = JsonSerializer.Deserialize<UpdateOvertimeSettingsCommand>(old, JsonSerializerOptions.Web)!;
        Assert.True(cmd is { RequireLateLeaveApproval: true, LateLeaveGraceMinutes: 15 });
        var v = new UpdateOvertimeSettingsValidator();
        Assert.True(v.Validate(cmd with { LateLeaveGraceMinutes = 0 }).IsValid);
        Assert.False(v.Validate(cmd with { LateLeaveGraceMinutes = 121 }).IsValid);
    }

    [Theory]
    [InlineData(45, "45 dakika")]
    [InlineData(120, "2 saat")]
    [InlineData(125, "2 saat 5 dakika")]
    public void Sure_Okunur_Yazilir(int minutes, string text) => Assert.Equal(text, LateLeave.Duration(minutes));
}
