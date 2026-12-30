using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;
using Shift.Application.Features.TimeClocks.ClockIn;
using Shift.Application.Features.TimeClocks.ClockOut;
using Shift.Application.Features.TimeClocks.Offline;
using Shift.Domain.Entities;
using Shift.Infrastructure.Authentication;
using Shift.Infrastructure.Persistence;
using ShiftEntity = Shift.Domain.Entities.Shift;

namespace Shift.Tests;

// İnternet yokken yazılan giriş/çıkış: kayıt, onay, çakışma, kilit ve kod kuralları.
public class OfflineClockTests
{
    private readonly Guid _t = Guid.NewGuid();
    private readonly ShiftDbContext _db;
    private readonly FakeCurrentUserProvider _cu = new();
    private readonly Dictionary<string, Guid> _id = new();
    private readonly Branch _branch, _other;

    public OfflineClockTests()
    {
        _db = new ShiftDbContext(new DbContextOptionsBuilder<ShiftDbContext>().UseInMemoryDatabase(Guid.NewGuid().ToString()).Options,
            new FakeTenantProvider { CurrentTenantId = _t });
        var tenant = new Tenant { Id = _t, Name = "Kafe" };
        _branch = new Branch { TenantId = _t, Tenant = tenant, Name = "Merkez" };
        _other = new Branch { TenantId = _t, Tenant = tenant, Name = "İkinci" };
        _db.AddRange(tenant, _branch, _other, new OvertimeSettings { TenantId = _t, RequireQrClock = true, LateGraceMinutes = 5, EarlyLeaveGraceMinutes = 5 });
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

    // Handler'ın IMediator'ı: içeride giriş/çıkış komutlarını aynı db ile çalıştırır.
    private Task<OfflineClockResult> Offline(string who, bool leaving, int secondsAgo, string? token = null, Guid? branch = null)
        => new OfflineClockHandler(_db, As(who), new FakeClockQrService(), new OfflineMediator(_db, _cu))
            .Handle(new(branch ?? _branch.Id, leaving, secondsAgo, token), default);

    private static DateTime WallAgo(int seconds) => BusinessTime.FromUtc(DateTime.UtcNow.AddSeconds(-seconds));

    // Testlerdeki sahte kod: "ok@{UTC an}" o an ekranda olan kod.
    private static string Tok(int secondsAgo) => "ok@" + DateTime.UtcNow.AddSeconds(-secondsAgo).ToString("O");

    private static void Near(DateTime expected, DateTime actual)
        => Assert.True(Math.Abs((actual - expected).TotalSeconds) <= 5, $"beklenen {expected:O}, gelen {actual:O}");

    private async Task<TimeClock> Open(string who, DateTime checkIn, ClockMethod method = ClockMethod.QR, Guid? branch = null)
    {
        var t = new TimeClock { TenantId = _t, UserId = _id[who], BranchId = branch ?? _branch.Id, CheckInTime = checkIn, Method = method };
        _db.Add(t);
        await _db.SaveChangesAsync();
        return t;
    }

    [Fact]
    public async Task Kodsuz_Giris_Onaya_Duser_Mudur_Bildirim_Alir()
    {
        var result = await Offline("elif", false, 3600);

        var t = await _db.TimeClocks.SingleAsync();
        Near(WallAgo(3600), t.CheckInTime);
        Assert.Equal(ClockMethod.Offline, t.Method);
        Assert.True(t.CheckInPending);
        Assert.True(result.Pending);
        Near(t.CheckInTime, result.At);

        var sent = await _db.Notifications.Where(n => n.Type == NotificationType.ClockRequested).ToListAsync();
        Assert.Contains(_id["mudur"], sent.Select(n => n.UserId));
        Assert.All(sent, n => Assert.Contains("internet yokken, kod okutmadan", n.Message));
    }

    [Fact]
    public async Task Kodlu_Giris_Ile_Kod_Okutarak_Yazilir()
    {
        var result = await Offline("elif", false, 3600, Tok(3600));

        var t = await _db.TimeClocks.SingleAsync();
        Assert.Equal(ClockMethod.OfflineQr, t.Method);
        Assert.True(t.CheckInPending && result.Pending);
        var sent = await _db.Notifications.Where(n => n.Type == NotificationType.ClockRequested).ToListAsync();
        Assert.All(sent, n => Assert.Contains("internet yokken kod okutarak", n.Message));
    }

    [Fact]
    public async Task Kod_Saati_Bir_Saat_Farkliysa_Yok_Sayilir()
    {
        await Offline("elif", false, 3600, Tok(0)); // kod şu an, telefon 1 saat önü diyor

        var t = await _db.TimeClocks.SingleAsync();
        Assert.Equal(ClockMethod.Offline, t.Method);
        Near(WallAgo(3600), t.CheckInTime);
    }

    [Fact]
    public async Task Cikis_Kaydi_Kapatir_Onaya_Duser()
    {
        await Offline("elif", false, 7200);
        var result = await Offline("elif", true, 600);

        var t = await _db.TimeClocks.SingleAsync();
        Near(WallAgo(600), t.CheckOutTime!.Value);
        Assert.Equal(ClockMethod.Offline, t.CheckOutMethod);
        Assert.True(t.CheckOutPending);
        Assert.True(result.Pending);
    }

    [Fact]
    public async Task Ayni_Giris_Iki_Kez_Gelirse_Tek_Kayit_Olur()
    {
        var first = await Offline("elif", false, 3600);
        var second = await Offline("elif", false, 3600);

        Assert.Single(await _db.TimeClocks.ToListAsync());
        Assert.Equal(first.At, second.At);
    }

    [Fact]
    public async Task Ayni_Cikis_Iki_Kez_Gelirse_Tek_Kayit_Olur()
    {
        await Offline("elif", false, 7200);
        var first = await Offline("elif", true, 600);
        var second = await Offline("elif", true, 600);

        Assert.Single(await _db.TimeClocks.ToListAsync());
        Assert.Equal(first.At, second.At);
    }

    [Fact]
    public async Task Acik_Kayit_Yokken_Cikis_Reddedilir()
    {
        await Assert.ThrowsAsync<InvalidOperationException>(() => Offline("elif", true, 600));
    }

    [Fact]
    public async Task Acik_Kayitken_Giris_Reddedilir()
    {
        await Open("elif", WallAgo(5 * 3600));
        await Assert.ThrowsAsync<InvalidOperationException>(() => Offline("elif", false, 3600));
    }

    [Fact]
    public async Task Giristen_Once_Cikis_Reddedilir_Kayit_Acik_Kalir()
    {
        var open = await Open("elif", WallAgo(3600));
        await Assert.ThrowsAsync<InvalidOperationException>(() => Offline("elif", true, 7200));

        Assert.Null((await _db.TimeClocks.SingleAsync(t => t.Id == open.Id)).CheckOutTime);
    }

    [Fact]
    public async Task Molanin_Icinde_Cikis_Reddedilir_Kayit_Acik_Kalir()
    {
        var open = await Open("elif", WallAgo(3600));
        _db.ClockBreaks.Add(new ClockBreak { TenantId = _t, TimeClockId = open.Id, UserId = _id["elif"], StartTime = WallAgo(600), StartMethod = ClockMethod.Request, TypeName = "Kısa mola" });
        await _db.SaveChangesAsync();

        await Assert.ThrowsAsync<InvalidOperationException>(() => Offline("elif", true, 1800));
        Assert.Null((await _db.TimeClocks.SingleAsync(t => t.Id == open.Id)).CheckOutTime);
    }

    [Fact]
    public async Task Kapali_Kayitla_Cakisan_Giris_Reddedilir()
    {
        _db.Add(new TimeClock { TenantId = _t, UserId = _id["elif"], BranchId = _branch.Id, CheckInTime = WallAgo(3 * 3600), CheckOutTime = WallAgo(3600), Method = ClockMethod.QR });
        await _db.SaveChangesAsync();

        await Assert.ThrowsAsync<InvalidOperationException>(() => Offline("elif", false, 2 * 3600));
    }

    [Fact]
    public async Task Kilitli_Bordroya_Giris_Reddedilir()
    {
        var today = DateOnly.FromDateTime(BusinessTime.Now());
        _db.Add(new OvertimeRecord { TenantId = _t, UserId = _id["elif"], PeriodStart = today.AddDays(-1), PeriodEnd = today.AddDays(1), IsLocked = true });
        await _db.SaveChangesAsync();

        await Assert.ThrowsAsync<InvalidOperationException>(() => Offline("elif", false, 3600));
        Assert.Empty(await _db.TimeClocks.ToListAsync());
    }

    [Fact]
    public async Task Sahibin_Girisi_Onay_Beklemez()
    {
        var result = await Offline("sahip", false, 3600);

        var t = await _db.TimeClocks.SingleAsync();
        Assert.False(t.CheckInPending);
        Assert.False(result.Pending);
    }

    [Fact]
    public async Task Baska_Subedeki_Acik_Kaydin_Cikisi_Kod_Sayilmaz_Yine_Yazilir()
    {
        await Open("elif", WallAgo(7200), ClockMethod.QR, _other.Id);

        await Offline("elif", true, 600, Tok(600), branch: _branch.Id);

        var t = await _db.TimeClocks.SingleAsync();
        Assert.Equal(ClockMethod.Offline, t.CheckOutMethod);
        Assert.NotNull(t.CheckOutTime);
    }

    [Fact]
    public async Task Gec_Giris_Vardiya_Baslangicindan_Sonra_Isaretlenir()
    {
        _db.Add(new ShiftEntity { TenantId = _t, BranchId = _branch.Id, PositionId = Guid.NewGuid(), UserId = _id["elif"], StartTime = WallAgo(2 * 3600), EndTime = WallAgo(-6 * 3600), Status = ShiftStatus.Published });
        await _db.SaveChangesAsync();

        await Offline("elif", false, 3600);

        Assert.True((await _db.TimeClocks.SingleAsync()).IsLate);
    }

    [Fact]
    public async Task Vardiya_Saatinde_Gelen_Gec_Sayilmaz()
    {
        _db.Add(new ShiftEntity { TenantId = _t, BranchId = _branch.Id, PositionId = Guid.NewGuid(), UserId = _id["elif"], StartTime = WallAgo(3600), EndTime = WallAgo(-5 * 3600), Status = ShiftStatus.Published });
        await _db.SaveChangesAsync();

        await Offline("elif", false, 3600);

        Assert.False((await _db.TimeClocks.SingleAsync()).IsLate);
    }

    [Fact]
    public void Dogrulama_Iki_Gunu_Ve_Sube_Kuralini_Uygular()
    {
        var validator = new OfflineClockValidator();
        bool Valid(Guid branch, int seconds) => validator.Validate(new OfflineClockCommand(branch, false, seconds)).IsValid;

        Assert.False(Valid(_branch.Id, -1));
        Assert.True(Valid(_branch.Id, OfflineClockValidator.MaxHours * 3600));
        Assert.False(Valid(_branch.Id, OfflineClockValidator.MaxHours * 3600 + 1));
        Assert.False(Valid(Guid.Empty, 0));
    }

    [Fact]
    public void Gercek_QR_Servisi_Bir_Saat_Sonra_Okunmaz_Gecmis_An_Okunur()
    {
        var cfg = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?> { ["Jwt:Key"] = new string('k', 40) }).Build();
        var issuedAt = new DateTimeOffset(2026, 6, 1, 9, 0, 5, TimeSpan.Zero);
        var clock = new FixedClock(issuedAt);
        var qr = new ClockQrService(cfg, clock);
        var (branch, opener) = (Guid.NewGuid(), Guid.NewGuid());

        var screen = qr.Issue(branch, null).Token;
        var panel = qr.Issue(branch, opener).Token;

        clock.Now = issuedAt.AddHours(1);
        Assert.Null(qr.Read(branch, screen));
        Assert.Null(qr.Read(branch, panel));

        var pastScreen = qr.ReadPast(branch, screen);
        Assert.NotNull(pastScreen);
        Assert.True((pastScreen!.At - issuedAt.UtcDateTime).Duration() <= TimeSpan.FromSeconds(10));
        Assert.Null(pastScreen.Source.OpenedBy);
        Assert.Equal(opener, qr.ReadPast(branch, panel)!.Source.OpenedBy);

        Assert.Null(qr.ReadPast(Guid.NewGuid(), screen));                        // başka şube
        var tampered = screen[..^1] + (screen[^1] == 'A' ? 'B' : 'A');           // imza bozuldu
        Assert.Null(qr.ReadPast(branch, tampered));
    }

    // Handler'ın içinde çağırdığı giriş/çıkış komutlarını aynı db ile çalıştırır.
    private sealed class OfflineMediator(ShiftDbContext db, FakeCurrentUserProvider cu) : MediatR.IMediator
    {
        public async Task<TResponse> Send<TResponse>(MediatR.IRequest<TResponse> request, CancellationToken ct = default)
        {
            var qr = new FakeClockQrService();
            object result = request switch
            {
                ClockInCommand c => await new ClockInHandler(db, cu, qr).Handle(c, ct),
                ClockOutCommand c => await new ClockOutHandler(db, cu, qr).Handle(c, ct),
                _ => throw new NotSupportedException()
            };
            return (TResponse)result;
        }
        public Task Send<TRequest>(TRequest request, CancellationToken ct = default) where TRequest : MediatR.IRequest => throw new NotSupportedException();
        public Task<object?> Send(object request, CancellationToken ct = default) => throw new NotSupportedException();
        public IAsyncEnumerable<TResponse> CreateStream<TResponse>(MediatR.IStreamRequest<TResponse> request, CancellationToken ct = default) => throw new NotSupportedException();
        public IAsyncEnumerable<object?> CreateStream(object request, CancellationToken ct = default) => throw new NotSupportedException();
        public Task Publish(object notification, CancellationToken ct = default) => throw new NotSupportedException();
        public Task Publish<TNotification>(TNotification notification, CancellationToken ct = default) where TNotification : MediatR.INotification => throw new NotSupportedException();
    }

    private sealed class FixedClock(DateTimeOffset now) : TimeProvider
    {
        public DateTimeOffset Now { get; set; } = now;
        public override DateTimeOffset GetUtcNow() => Now;
    }
}
