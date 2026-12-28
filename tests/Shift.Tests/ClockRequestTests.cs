using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Exceptions;
using Shift.Application.Common.Security;
using Shift.Application.Common.Services;
using Shift.Application.Common.Services.Overtime;
using Shift.Application.Features.Overtime.Close;
using Shift.Application.Features.TimeClocks.Add;
using Shift.Application.Features.TimeClocks.ClockIn;
using Shift.Application.Features.TimeClocks.ClockOut;
using Shift.Application.Features.TimeClocks.Correct;
using Shift.Application.Features.TimeClocks.Decide;
using Shift.Application.Features.TimeClocks.List;
using Shift.Application.Features.TimeClocks.Screens;
using Shift.Domain.Entities;
using Shift.Infrastructure.Persistence;
using ShiftEntity = Shift.Domain.Entities.Shift;

namespace Shift.Tests;

// "Yalnız QR" açıkken: şube ekranı, "Kodu okutamıyorum" isteği ve yöneticinin eklediği kayıt.
public class ClockRequestTests
{
    private readonly Guid _t = Guid.NewGuid();
    private readonly ShiftDbContext _db;
    private readonly FakeCurrentUserProvider _cu = new();
    private readonly Dictionary<string, Guid> _id = new();
    private readonly Branch _branch;
    private readonly DateTime _now = BusinessTime.Now();

    public ClockRequestTests()
    {
        _db = new ShiftDbContext(new DbContextOptionsBuilder<ShiftDbContext>().UseInMemoryDatabase(Guid.NewGuid().ToString()).Options,
            new FakeTenantProvider { CurrentTenantId = _t });
        var tenant = new Tenant { Id = _t, Name = "Kafe" };
        _branch = new Branch { TenantId = _t, Tenant = tenant, Name = "Merkez" };
        _db.AddRange(tenant, _branch, new OvertimeSettings { TenantId = _t, RequireQrClock = true, LateGraceMinutes = 5, EarlyLeaveGraceMinutes = 5 });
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
    private Task In(string who, ClockMethod method, string? token = null, string? note = null)
        => new ClockInHandler(_db, As(who), new FakeClockQrService()).Handle(new(_branch.Id, method, token, note), default);
    private Task Out(string who, string? token = null, bool request = false, string? note = null)
        => new ClockOutHandler(_db, As(who), new FakeClockQrService()).Handle(new(token, request, note), default);
    private Task Decide(TimeClock t, bool approve, string? note = null)
        => new DecideClockRequestHandler(_db, As("mudur")).Handle(new(t.Id, approve, note), default);
    private Task<TimeClock> Last() => _db.TimeClocks.IgnoreQueryFilters([TimeClock.RejectedFilter]).OrderByDescending(t => t.CreatedAt).FirstAsync();
    private Task<List<Notification>> Sent(NotificationType type) => _db.Notifications.Where(n => n.Type == type).ToListAsync();
    private Task<List<TimeClockDto>> List(bool withRejected = false) => ListAsync(withRejected);
    private async Task<List<TimeClockDto>> ListAsync(bool withRejected)
        => [.. await new ListTimeClocksHandler(_db, As("sahip")).Handle(new(false, _branch.Id, null, null, WithRejected: withRejected), default)];

    [Fact]
    public async Task Kodun_Kaynagi_Kayda_Yazilir()
    {
        await In("elif", ClockMethod.QR, $"ok:{_id["mudur"]}");
        await Out("elif", "ok");
        var row = Assert.Single(await List());
        Assert.Equal(("QR", "mudur", "Screen", (string?)null), (row.Method, row.CodeUserName, row.CheckOutMethod, row.CheckOutCodeUserName));
        Assert.False(row.CheckInPending || row.CheckOutPending);
        Assert.Empty(await Sent(NotificationType.ClockRequested));
    }

    [Fact]
    public async Task Kodu_Okutamayanin_Girisi_Ve_Cikisi_Onay_Bekler_Karar_Verene_Bildirim_Gider()
    {
        _db.Add(new ShiftEntity { TenantId = _t, BranchId = _branch.Id, PositionId = Guid.NewGuid(), UserId = _id["elif"], StartTime = _now.AddMinutes(-20), EndTime = _now.AddHours(6), Status = ShiftStatus.Published });
        await _db.SaveChangesAsync();
        await Assert.ThrowsAsync<InvalidOperationException>(() => In("elif", ClockMethod.Manual));

        await In("elif", ClockMethod.Request, note: " Ekran kapalı ");
        var t = await Last();
        Assert.True(t is { CheckInPending: true, IsLate: true, RequestNote: "Ekran kapalı", Method: ClockMethod.Request });
        var sent = await Sent(NotificationType.ClockRequested);
        Assert.Equal(new[] { _id["mudur"] }, sent.Select(n => n.UserId)); // müdür varken sahip almaz
        Assert.All(sent, n => Assert.Matches(@"^elif kod okutmadan giriş yaptı, saat \d\d:\d\d\. \d\d:\d\d vardiyasına 20 dakika geç\. Onayını bekliyor\. Not: Ekran kapalı$", n.Message));
        Assert.Empty(await Sent(NotificationType.LateClockIn)); // aynı giriş için ikinci bildirim yok

        await Out("elif", request: true, note: "Hâlâ kapalı");
        Assert.True(t is { CheckOutPending: true, CheckOutMethod: ClockMethod.Request, RequestNote: "Ekran kapalı / Hâlâ kapalı" });

        // Karar bekleyen kayıt sonraki ayda da görünür.
        var later = await new ListTimeClocksHandler(_db, As("sahip")).Handle(new(false, _branch.Id, _now.AddDays(40), null, WithOpen: true), default);
        Assert.Equal(t.Id, Assert.Single(later).Id);
        Assert.Single(await new ListTimeClocksHandler(_db, As("sahip")).Handle(new(false, _branch.Id, null, null, PendingOnly: true), default));

        await Decide(t, true);
        Assert.False(t.CheckInPending || t.CheckOutPending);
        Assert.Contains("girişin ve", Assert.Single(await Sent(NotificationType.ClockRequestDecided)).Message);
        await Assert.ThrowsAsync<InvalidOperationException>(() => Decide(t, true)); // ikinci karar yok
    }

    [Fact]
    public async Task Yoneticinin_Istegi_Bekler_Sahibe_Yalniz_Gunluk_Isi_Yurutuyorsa_Gider_Sahibin_Girisi_Beklemez()
    {
        await In("mudur", ClockMethod.Request);
        Assert.True((await Last()).CheckInPending);
        Assert.Empty(await Sent(NotificationType.ClockRequested)); // karar verecek başka müdür yok: Puantaj'da bekler

        (await _db.Users.SingleAsync(u => u.Id == _id["sahip"])).RunsDailyWork = true;
        await _db.SaveChangesAsync();
        await Out("mudur", request: true);
        Assert.Equal(_id["sahip"], Assert.Single(await Sent(NotificationType.ClockRequested)).UserId);

        await In("sahip", ClockMethod.Request);
        Assert.False((await _db.TimeClocks.SingleAsync(t => t.UserId == _id["sahip"])).CheckInPending);
        Assert.Single(await Sent(NotificationType.ClockRequested));
    }

    [Fact]
    public async Task Reddedilen_Giris_Saatlere_Sayilmaz_Yalniz_Puantajda_Gorunur_Kisi_Yeniden_Girebilir()
    {
        await In("elif", ClockMethod.Request);
        var t = await Last();
        await Decide(t, false, "Şubede değildi");

        Assert.Equal((_id["mudur"], "Şubede değildi"), (t.RejectedByUserId, t.RejectNote));
        Assert.Contains("Şubede değildi", Assert.Single(await Sent(NotificationType.ClockRequestDecided)).Message);
        Assert.Empty(await List());
        Assert.True(Assert.Single(await List(withRejected: true)) is { Rejected: true, CheckInPending: false, WorkedMinutes: null });
        // Çıkışsız kalan ret, "çıkışı unutulmuş" kayıt gibi sonraki aylara taşınmaz.
        Assert.Empty(await new ListTimeClocksHandler(_db, As("sahip")).Handle(new(false, _branch.Id, _now.AddDays(1), null, WithOpen: true, WithRejected: true), default));
        await In("elif", ClockMethod.QR, "ok"); // açık kaydı kalmadı
        Assert.Single(await List());
    }

    [Fact]
    public async Task Kodla_Girenin_Cikis_Istegi_Reddedilmez_Saat_Duzeltilince_Onay_Yerine_Gecer()
    {
        await In("elif", ClockMethod.QR, "ok");
        var t = await Last();
        t.CheckInTime = _now.AddHours(-5);
        await _db.SaveChangesAsync();
        await Out("elif", request: true);
        await Assert.ThrowsAsync<InvalidOperationException>(() => Decide(t, false, "Yanlış"));

        await new CorrectTimeClockHandler(_db, As("mudur")).Handle(new(t.Id, _now.AddHours(-5), _now.AddHours(-1), "17:00'de çıktı"), default);
        Assert.False(t.CheckOutPending);
        Assert.Equal(ClockMethod.Request, t.CheckOutMethod); // nasıl yapıldığı değişmez
    }

    [Fact]
    public async Task Karar_Bekleyen_Kayit_Varken_Donem_Kapanmaz()
    {
        var day = new DateTime(2026, 6, 1, 9, 0, 0, DateTimeKind.Utc);
        var t = new TimeClock { TenantId = _t, UserId = _id["elif"], BranchId = _branch.Id, CheckInTime = day, CheckOutTime = day.AddHours(8), Method = ClockMethod.Request, CheckInPending = true };
        _db.Add(t);
        await _db.SaveChangesAsync();
        Task Close() => new CloseOvertimePeriodHandler(_db, new OvertimeCalculator(_db), As("sahip")).Handle(new(_id["elif"], new(2026, 6, 1), new(2026, 6, 7)), default);

        Assert.Contains("01.06", (await Assert.ThrowsAsync<InvalidOperationException>(Close)).Message);
        await Decide(t, true);
        await Close();
        Assert.Single(await _db.OvertimeRecords.ToListAsync());
    }

    [Fact]
    public async Task Yonetici_Unutulan_Girisi_Ekler_Cakisan_Gelecek_Ve_Kapali_Donem_Reddedilir()
    {
        var day = _now.Date.AddDays(-2);
        Task<Guid> Add(DateTime from, DateTime? to) => new AddTimeClockHandler(_db, As("mudur")).Handle(new(_id["elif"], _branch.Id, from, to, " Telefonu bozuktu "), default);
        _db.Add(new ShiftEntity { TenantId = _t, BranchId = _branch.Id, PositionId = Guid.NewGuid(), UserId = _id["elif"], StartTime = day.AddHours(9), EndTime = day.AddHours(17), Status = ShiftStatus.Published });
        await _db.SaveChangesAsync();

        var id = await Add(day.AddHours(9).AddMinutes(30), day.AddHours(17));
        var t = await _db.TimeClocks.SingleAsync(x => x.Id == id);
        Assert.True(t is { Method: ClockMethod.Added, CheckOutMethod: ClockMethod.Added, IsLate: true, ShiftId: not null, CorrectionNote: "Telefonu bozuktu" });
        Assert.Equal(_id["mudur"], t.CorrectedByUserId);
        Assert.Contains("kayıt eklendi", Assert.Single(await Sent(NotificationType.ClockCorrected)).Message);

        await Assert.ThrowsAsync<InvalidOperationException>(() => Add(day.AddHours(16), day.AddHours(18)));   // çakışıyor
        await Assert.ThrowsAsync<InvalidOperationException>(() => Add(_now.AddHours(1), _now.AddHours(2)));   // gelecek
        await Assert.ThrowsAsync<InvalidOperationException>(() => Add(day.AddDays(-1), null));                // eski kayıt açık kalmaz
        await Add(_now.AddHours(-1), null); // hâlâ içeride

        _db.Add(new OvertimeRecord { TenantId = _t, UserId = _id["elif"], PeriodStart = DateOnly.FromDateTime(day).AddDays(-40), PeriodEnd = DateOnly.FromDateTime(day).AddDays(-20), IsLocked = true });
        await _db.SaveChangesAsync();
        await Assert.ThrowsAsync<InvalidOperationException>(() => Add(day.AddDays(-30).AddHours(9), day.AddDays(-30).AddHours(17)));
    }

    [Theory]
    [InlineData(ClockMethod.QR, true)]
    [InlineData(ClockMethod.Manual, true)]
    [InlineData(ClockMethod.Request, true)]
    [InlineData(ClockMethod.Screen, false)] // kaynağı istemci uyduramaz
    [InlineData(ClockMethod.Added, false)]
    public void Istemci_Yalniz_Kendi_Yontemini_Soyler(ClockMethod method, bool ok)
        => Assert.Equal(ok, new ClockInValidator().Validate(new ClockInCommand(Guid.NewGuid(), method)).IsValid);

    [Fact]
    public async Task Sube_Ekrani_Anahtariyla_Kod_Gosterir_Kaldirilinca_Susar()
    {
        var create = new CreateClockScreenHandler(_db, As("mudur"));
        var made = await create.Handle(new(_branch.Id, " Kasa tableti "), default);
        Assert.NotEqual(made.Token, (await _db.ClockScreens.SingleAsync()).TokenHash); // anahtarın kendisi saklanmaz

        _cu.CurrentUserId = null; // cihazda oturum yok
        Task<ClockScreenCode> Code(string token) => new ClockScreenCodeHandler(_db, new FakeClockQrService()).Handle(new(token), default);
        var code = await Code(made.Token);
        Assert.Equal((_branch.Id, "Merkez", "ok"), (code.BranchId, code.BranchName, code.Token));
        await Assert.ThrowsAsync<UnauthorizedAccessException>(() => Code("uydurma"));
        await Assert.ThrowsAsync<UnauthorizedAccessException>(() => Code(TokenHasher.Hash(made.Token)));

        var row = Assert.Single(await new ListClockScreensHandler(_db).Handle(new(_branch.Id), default));
        Assert.Equal(("Kasa tableti", "mudur", true), (row.Name, row.CreatedByName, row.LastSeenAt is not null));

        _branch.IsActive = false; // kapatılan şube
        await _db.SaveChangesAsync();
        await Assert.ThrowsAsync<UnauthorizedAccessException>(() => Code(made.Token));
        _branch.IsActive = true;
        await _db.SaveChangesAsync();

        await new RemoveClockScreenHandler(_db).Handle(new(row.Id), default);
        await Assert.ThrowsAsync<UnauthorizedAccessException>(() => Code(made.Token));

        As("mudur");
        for (var i = 0; i < CreateClockScreenHandler.MaxPerBranch; i++) await create.Handle(new(_branch.Id, "E" + i), default);
        await Assert.ThrowsAsync<InvalidOperationException>(() => create.Handle(new(_branch.Id, "Fazla"), default));
    }
}
