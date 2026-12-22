using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Services;
using Shift.Application.Features.ShiftPool.Pending;
using Shift.Application.Features.ShiftPool.Take;
using Shift.Application.Features.Shifts.Compliance;
using Shift.Application.Features.Shifts.PublishShift;
using Shift.Application.Features.Shifts.PublishWeek;
using Shift.Application.Features.Shifts.Update;
using Shift.Application.Features.ShiftTrades;
using Shift.Domain.Entities;
using Shift.Infrastructure.Persistence;
using ShiftEntity = Shift.Domain.Entities.Shift;

namespace Shift.Tests;

// Kanun denetiminin veritabanı ve akış tarafı: yayınlama kapısı, gerekçe, havuz, takas, izolasyon.
public class LaborComplianceTests
{
    private readonly string _dbName = Guid.NewGuid().ToString();
    private readonly FakeCurrentUserProvider _cu = new();
    private ShiftDbContext _db = null!;
    private Guid _tenant, _a, _b, _pos, _owner, _ali, _veli;
    // Gelecekteki bir Pazartesi; yıl dönümüne denk gelmesin diye sabit değil, bugüne göre.
    private readonly DateTime _mon = NextMonday();

    private static DateTime NextMonday()
    {
        var d = BusinessTime.Now().Date.AddDays(21);
        while (d.DayOfWeek != DayOfWeek.Monday) d = d.AddDays(1);
        return DateTime.SpecifyKind(d, DateTimeKind.Utc);
    }

    private ShiftDbContext Open(Guid tenant) => new(
        new DbContextOptionsBuilder<ShiftDbContext>().UseInMemoryDatabase(_dbName).Options,
        new FakeTenantProvider { CurrentTenantId = tenant });

    // Kapı testleri sıkı denetimle, paysız çalışır; varsayılan esnek davranışın testleri en altta.
    private Task SetupAsync() => SetupAsync(new() { LaborCheckMode = LaborCheckMode.RequireReason, LaborToleranceMinutes = 0 });

    private async Task SetupAsync(OvertimeSettings? settings)
    {
        _tenant = Guid.NewGuid();
        _db = Open(_tenant);
        var a = new Branch { TenantId = _tenant, Name = "A" };
        var b = new Branch { TenantId = _tenant, Name = "B" };
        var pos = new Position { TenantId = _tenant, Name = "Barista" };
        var ownerRole = new Role { Type = RoleType.Owner, Name = "Owner" };
        var staffRole = new Role { Type = RoleType.Staff, Name = "Staff" };
        User U(string n) => new() { TenantId = _tenant, FullName = n, Email = n + Guid.NewGuid() + "@x.com", PasswordHash = "x", PositionId = pos.Id, IsActive = true };
        var (o, ali, veli) = (U("Sahip"), U("Ali"), U("Veli"));
        _db.AddRange(a, b, pos, ownerRole, staffRole, o, ali, veli);
        _db.UserRoles.AddRange(
            new UserRole { TenantId = _tenant, UserId = o.Id, RoleId = ownerRole.Id },
            new UserRole { TenantId = _tenant, UserId = ali.Id, RoleId = staffRole.Id },
            new UserRole { TenantId = _tenant, UserId = veli.Id, RoleId = staffRole.Id });
        if (settings is not null) { settings.TenantId = _tenant; _db.OvertimeSettings.Add(settings); }
        foreach (var u in new[] { ali, veli })
            _db.UserBranches.Add(new UserBranch { TenantId = _tenant, UserId = u.Id, BranchId = a.Id });
        await _db.SaveChangesAsync();
        (_a, _b, _pos, _owner, _ali, _veli) = (a.Id, b.Id, pos.Id, o.Id, ali.Id, veli.Id);
        _cu.CurrentUserId = _owner;
    }

    private async Task<ShiftEntity> Add(Guid? user, int day, double start, double hours,
        ShiftStatus status = ShiftStatus.Draft, Guid? branch = null)
    {
        var s = new ShiftEntity
        {
            TenantId = _tenant, BranchId = branch ?? _a, PositionId = _pos, UserId = user, Status = status,
            StartTime = _mon.AddDays(day).AddHours(start), EndTime = _mon.AddDays(day).AddHours(start + hours)
        };
        _db.Shifts.Add(s);
        await _db.SaveChangesAsync();
        return s;
    }

    private Task<PublishWeekResult> Publish(string? reason = null, int week = 0) => new PublishWeekHandler(_db, _cu)
        .Handle(new PublishWeekCommand(_a, _mon.AddDays(7 * week), _mon.AddDays(7 * week + 7), reason), default);

    private Task<IReadOnlyList<ScheduleIssueDto>> Issues(Guid? branch = null) => new ScheduleComplianceHandlers(_db, _cu)
        .Handle(new ScheduleComplianceQuery(branch ?? _a, _mon, _mon.AddDays(7)), default);

    [Fact]
    public async Task Gerekcesiz_Yayin_Durur_Hicbir_Vardiya_Yayinlanmaz()
    {
        await SetupAsync();
        var bad = await Add(_ali, 0, 8, 13);
        var ok = await Add(_veli, 0, 8, 8);
        var ex = await Assert.ThrowsAsync<InvalidOperationException>(() => Publish("   "));
        Assert.Contains("gerekçe", ex.Message);
        await using var fresh = Open(_tenant);
        Assert.All(await fresh.Shifts.ToListAsync(), s => Assert.Equal(ShiftStatus.Draft, s.Status));
        Assert.Empty(await fresh.Notifications.ToListAsync());
        _ = (bad, ok);
    }

    [Fact]
    public async Task Gerekceyle_Yayinlanir_Ve_Kim_Neden_Kaydi_Kalir()
    {
        await SetupAsync();
        await Add(_ali, 0, 8, 13);
        Assert.Equal(1, (await Publish("  Cenaze nedeniyle eksik kadro ")).PublishedCount);
        var r = await _db.LaborRuleReasons.SingleAsync();
        Assert.Equal((_ali, _owner, LaborRule.DailyLimit, "Cenaze nedeniyle eksik kadro", _tenant),
            (r.UserId, r.CreatedByUserId, r.Rule, r.Reason, r.TenantId));
        var issue = Assert.Single(await Issues());
        Assert.Equal(("Cenaze nedeniyle eksik kadro", "Sahip"), (issue.Reason, issue.ReasonBy));
    }

    [Fact]
    public async Task Yalniz_Fazla_Mesai_Varsa_Gerekce_Istenmez()
    {
        await SetupAsync();
        for (var d = 0; d < 6; d++) await Add(_ali, d, 9, 8);   // 48 saat, sınırların hepsi uygun
        Assert.Equal(6, (await Publish()).PublishedCount);
        Assert.False(Assert.Single(await Issues()).NeedsReason);
    }

    [Fact]
    public async Task Tek_Vardiya_Yayini_Da_Ayni_Kapidan_Gecer()
    {
        await SetupAsync();
        var s = await Add(_ali, 0, 8, 13);
        var h = new PublishShiftHandler(_db, _cu);
        await Assert.ThrowsAsync<InvalidOperationException>(() => h.Handle(new PublishShiftCommand(s.Id), default));
        await h.Handle(new PublishShiftCommand(s.Id, "Eksik kadro"), default);
        Assert.Equal(1, await _db.LaborRuleReasons.CountAsync());
    }

    [Fact]
    public async Task Onceki_Vardiya_Sonradan_Yayinlaninca_Da_Dinlenme_Kurali_Yakalanir()
    {
        await SetupAsync();
        await Add(_ali, 1, 6, 6, ShiftStatus.Published);
        var prev = await Add(_ali, 0, 16, 7);
        await Assert.ThrowsAsync<InvalidOperationException>(
            () => new PublishShiftHandler(_db, _cu).Handle(new PublishShiftCommand(prev.Id), default));
    }

    [Fact]
    public async Task Asim_Buyurse_Eski_Gerekce_Yetmez_Kuculurse_Yeter()
    {
        await SetupAsync();
        var s = await Add(_ali, 0, 8, 13);
        await Publish("Eksik kadro");
        s.EndTime = s.EndTime.AddMinutes(-30);
        await _db.SaveChangesAsync();
        Assert.NotNull(Assert.Single(await Issues()).Reason);
        s.EndTime = s.EndTime.AddHours(2);
        await _db.SaveChangesAsync();
        Assert.Null(Assert.Single(await Issues()).Reason);
    }

    [Fact]
    public async Task Tek_Uyariya_Gerekce_Yazilir_Uyari_Yoksa_Reddedilir()
    {
        await SetupAsync();
        await Add(_ali, 0, 8, 13);
        var h = new ScheduleComplianceHandlers(_db, _cu);
        var i = Assert.Single(await Issues());
        await h.Handle(new SetLaborReasonCommand(_a, _ali, i.Rule, i.Period, "Eksik kadro"), default);
        Assert.Equal(1, (await Publish()).PublishedCount);

        await Assert.ThrowsAsync<InvalidOperationException>(
            () => h.Handle(new SetLaborReasonCommand(_a, _veli, i.Rule, i.Period, "x"), default));
        await Assert.ThrowsAsync<InvalidOperationException>(   // uyarı A şubesinin, B üzerinden yazılamaz
            () => h.Handle(new SetLaborReasonCommand(_b, _ali, i.Rule, i.Period, "x"), default));
    }

    [Fact]
    public async Task Uzun_Kesintisiz_Dizide_Gerekce_Dogru_Haftaya_Yazilir()
    {
        await SetupAsync();
        for (var d = -60; d < 7; d++) await Add(_ali, d, 9, 5, d < 0 ? ShiftStatus.Published : ShiftStatus.Draft);
        var i = Assert.Single(await Issues(), x => x.Rule == (int)LaborRule.WeeklyRest);
        await new ScheduleComplianceHandlers(_db, _cu).Handle(new SetLaborReasonCommand(_a, _ali, i.Rule, i.Period, "Kabul"), default);
        Assert.NotNull(Assert.Single(await Issues(), x => x.Rule == (int)LaborRule.WeeklyRest).Reason);
        Assert.Equal(7, (await Publish()).PublishedCount);
    }

    [Fact]
    public async Task Diger_Subedeki_Vardiya_Da_Sayilir()
    {
        await SetupAsync();
        await Add(_ali, 0, 16, 7, ShiftStatus.Published, _b);
        var next = await Add(_ali, 1, 6, 6);
        var i = Assert.Single(await Issues());
        Assert.Equal((int)LaborRule.RestBetween, i.Rule);
        Assert.Equal([next.Id], i.ShiftIds);
    }

    [Fact]
    public async Task Vardiya_Guncellenirken_Kendi_Eski_Hali_Sayilmaz()
    {
        await SetupAsync();
        var s = await Add(_ali, 0, 9, 8);
        var warnings = await new ShiftRuleChecker(_db).CheckAsync(_ali, s.StartTime.AddHours(8), s.EndTime.AddHours(5), s.Id, default);
        Assert.Empty(warnings);
    }

    [Fact]
    public async Task Yillik_270_Saat_Dolunca_Uyari_Gerekce_Ister()
    {
        await SetupAsync();
        // Yıl içinde 27 hafta × 10 saat fazla mesai = 270; 28. hafta sınırı aşar.
        var start = new DateTime(_mon.Year, 1, 7, 0, 0, 0, DateTimeKind.Utc);
        while (start.DayOfWeek != DayOfWeek.Monday) start = start.AddDays(-1);
        start = start.AddDays(7);
        for (var w = 0; w < 28; w++)
            for (var d = 0; d < 5; d++)
                _db.Shifts.Add(new ShiftEntity
                {
                    TenantId = _tenant, BranchId = _a, PositionId = _pos, UserId = _ali, Status = ShiftStatus.Published,
                    StartTime = start.AddDays(7 * w + d).AddHours(8), EndTime = start.AddDays(7 * w + d).AddHours(19)
                });
        await _db.SaveChangesAsync();

        async Task<bool> Exceeds(int week) => (await LaborCompliance.EvaluateAsync(
            _db, [_ali], start.AddDays(7 * week), start.AddDays(7 * week + 6), default)).Any(i => i.Issue.Rule == LaborRule.AnnualOvertime);
        Assert.False(await Exceeds(26));   // tam 270
        Assert.True(await Exceeds(27));    // 280
    }

    [Fact]
    public async Task Onaysiz_Havuzda_Bile_Kanunu_Asan_Alim_Yoneticiye_Duser_Uyari_Gorunur()
    {
        await SetupAsync();
        _db.ShiftPoolSettings.Add(new ShiftPoolSettings { TenantId = _tenant, ApprovalMode = PoolApprovalMode.Open });
        await Add(_ali, 0, 16, 7, ShiftStatus.Published);
        var risky = await Add(null, 1, 6, 6, ShiftStatus.UpForGrabs);
        var safe = await Add(null, 3, 9, 6, ShiftStatus.UpForGrabs);

        _cu.CurrentUserId = _ali;
        var h = new TakeShiftHandler(_db, _cu, new ShiftRuleChecker(_db));
        await h.Handle(new TakeShiftCommand(safe.Id), default);
        await h.Handle(new TakeShiftCommand(risky.Id), default);
        Assert.Equal(_ali, (await _db.Shifts.FindAsync(safe.Id))!.UserId);
        Assert.Null((await _db.Shifts.FindAsync(risky.Id))!.UserId);

        _cu.CurrentUserId = _owner;
        var pending = Assert.Single(await new PendingShiftSwapsHandler(_db, _cu).Handle(new PendingShiftSwapsQuery(), default));
        Assert.Contains(pending.Warnings, w => w.Contains("Yetersiz dinlenme"));
    }

    [Fact]
    public async Task Bekleyen_Takasta_Alacak_Kisinin_Uyarisi_Gorunur_Birakilan_Vardiya_Sayilmaz()
    {
        await SetupAsync();
        // Ali Sal 06 vardiyasını Veli'ye verir; Veli Pzt gece 23'e kadar çalışıyor → Veli için ihlal.
        var give = await Add(_ali, 1, 6, 6, ShiftStatus.Published);
        await Add(_veli, 0, 16, 7, ShiftStatus.Published);
        var back = await Add(_veli, 1, 13, 6, ShiftStatus.Published);
        _db.ShiftTrades.Add(new ShiftTrade
        {
            TenantId = _tenant, BranchId = _a, RequesterUserId = _ali, TargetUserId = _veli, Scope = TradeScope.Single,
            RequesterShiftId = give.Id, TargetShiftId = back.Id, Status = TradeStatus.AwaitingManager
        });
        await _db.SaveChangesAsync();
        var t = Assert.Single(await new ShiftTradeQueryHandlers(_db, _cu).Handle(new PendingShiftTradesQuery(), default));
        var w = Assert.Single(t.Warnings);
        Assert.StartsWith("Veli: Yetersiz dinlenme", w);
    }

    [Fact]
    public async Task Baska_Isletmenin_Gerekcesi_Ve_Vardiyasi_Gorunmez()
    {
        await SetupAsync();
        await Add(_ali, 0, 8, 13);
        await Publish("Eksik kadro");
        await using var other = Open(Guid.NewGuid());
        Assert.Empty(await other.LaborRuleReasons.ToListAsync());
        Assert.Empty(await new ScheduleComplianceHandlers(other, _cu)
            .Handle(new ScheduleComplianceQuery(_a, _mon, _mon.AddDays(7)), default));
        Assert.Empty(await LaborCompliance.EvaluateAsync(other, [_ali], _mon, _mon.AddDays(7), default));
    }

    // ── Esneklik ──

    [Fact]
    public async Task Varsayilan_Yalniz_Bilgi_Verir_Yayini_Durdurmaz_Her_Kayitta_Uyarmaz()
    {
        await SetupAsync(null);
        var s = await Add(_ali, 0, 8, 13);
        Assert.Empty(await new ShiftRuleChecker(_db).CheckAsync(_ali, s.StartTime, s.EndTime, s.Id, default));
        Assert.Equal(1, (await Publish()).PublishedCount);
        Assert.Empty(await _db.LaborRuleReasons.ToListAsync());
        var i = Assert.Single(await Issues());
        Assert.Equal((true, false, false), (i.IsLimit, i.NeedsReason, i.BlocksPublish));
    }

    [Fact]
    public async Task Varsayilanda_Yarim_Saatlik_Asim_Gosterilmez()
    {
        await SetupAsync(null);
        await Add(_ali, 0, 8, 12.5);                              // 11,5 saat çalışma
        await Add(_veli, 0, 16, 7); await Add(_veli, 1, 9.5, 6);  // 10,5 saat dinlenme
        Assert.Empty(await Issues());
        await Add(_ali, 3, 8, 12.75);
        Assert.Single(await Issues());
    }

    [Fact]
    public async Task Varsayilanda_Havuzdan_Alim_Kanun_Yuzunden_Onaya_Dusmez()
    {
        await SetupAsync(null);
        _db.ShiftPoolSettings.Add(new ShiftPoolSettings { TenantId = _tenant, ApprovalMode = PoolApprovalMode.Open });
        await Add(_ali, 0, 16, 7, ShiftStatus.Published);
        var open = await Add(null, 1, 6, 6, ShiftStatus.UpForGrabs);
        _cu.CurrentUserId = _ali;
        await new TakeShiftHandler(_db, _cu, new ShiftRuleChecker(_db)).Handle(new TakeShiftCommand(open.Id), default);
        Assert.Equal(_ali, (await _db.Shifts.FindAsync(open.Id))!.UserId);
    }

    [Fact]
    public async Task Kapali_Kural_Ve_Kapali_Denetim_Gorunmez()
    {
        await SetupAsync(null);
        await Add(_ali, 0, 8, 13);
        await Add(_ali, 1, 6, 6);
        Assert.Equal(2, (await Issues()).Count);
        var h = new LaborCheckSettingsHandlers(_db);

        await h.Handle(new UpdateLaborCheckSettingsCommand(2, 0, [(int)LaborRule.DailyLimit]), default);
        Assert.Equal((int)LaborRule.RestBetween, Assert.Single(await Issues()).Rule);
        var saved = await h.Handle(new GetLaborCheckSettingsQuery(), default);
        Assert.Equal((2, 0), (saved.Mode, saved.ToleranceMinutes));
        Assert.Equal([(int)LaborRule.DailyLimit], saved.DisabledRules);
        await Assert.ThrowsAsync<InvalidOperationException>(() => Publish());

        await h.Handle(new UpdateLaborCheckSettingsCommand(0, 0, []), default);
        Assert.Empty(await Issues());
        Assert.Equal(2, (await Publish()).PublishedCount);
    }

    [Theory]
    [InlineData(3, 30, new int[0], false)]
    [InlineData(1, 121, new int[0], false)]
    [InlineData(1, -1, new int[0], false)]
    [InlineData(1, 30, new[] { 6 }, false)]   // fazla mesai bilgisi kural değil, kapatılamaz
    [InlineData(1, 30, new[] { 40 }, false)]
    [InlineData(0, 120, new[] { 1, 5 }, true)]
    public void Ayar_Dogrulamasi(int mode, int tolerance, int[] off, bool valid)
        => Assert.Equal(valid, new UpdateLaborCheckSettingsValidator().Validate(new UpdateLaborCheckSettingsCommand(mode, tolerance, off)).IsValid);
}
