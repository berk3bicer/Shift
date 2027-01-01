using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Shift.Application.Common.Authorization;
using Shift.Application.Common.Behaviors;
using Shift.Application.Common.Exceptions;
using Shift.Application.Common.Services;
using Shift.Application.Common.Services.Overtime;
using Shift.Application.Features.Overtime.Close;
using Shift.Application.Features.Overtime.Readiness;
using Shift.Application.Features.OvertimeSettings.Update;
using Shift.Application.Features.TimeClocks.Breaks;
using Shift.Application.Features.TimeClocks.ClockIn;
using Shift.Application.Features.TimeClocks.ClockOut;
using Shift.Application.Features.TimeClocks.Correct;
using Shift.Application.Features.TimeClocks.Decide;
using Shift.Application.Features.TimeClocks.List;
using Shift.Application.Features.TimeClocks.Qr;
using Shift.Application.Features.TimeClocks.Scan;
using Shift.Domain.Entities;
using Shift.Infrastructure.Authentication;
using Shift.Infrastructure.Background;
using Shift.Infrastructure.Persistence;

namespace Shift.Tests;

// Gerçek mola, "Yalnız QR / Düğmeler" ve onay.
public class ClockBreakTests
{
    private readonly Guid _t = Guid.NewGuid();
    private readonly string _store = Guid.NewGuid().ToString();
    private readonly ShiftDbContext _db;
    private readonly FakeCurrentUserProvider _cu = new();
    private readonly Dictionary<string, Guid> _id = new();
    private readonly Branch _branch, _other;
    private readonly OvertimeSettings _settings;
    private readonly DateTime _now = BusinessTime.Now();
    private static readonly DateTime Day = new(2026, 6, 1, 9, 0, 0, DateTimeKind.Utc);

    public ClockBreakTests()
    {
        _db = Context(_t);
        var tenant = new Tenant { Id = _t, Name = "Kafe" };
        _branch = new Branch { TenantId = _t, Tenant = tenant, Name = "Merkez" };
        _other = new Branch { TenantId = _t, Tenant = tenant, Name = "İkinci" };
        _settings = new OvertimeSettings { TenantId = _t };
        _db.AddRange(tenant, _branch, _other, _settings);
        _db.AddRange(BreakType.Defaults(_t));
        foreach (var (name, type) in new[] { ("sahip", RoleType.Owner), ("mudur", RoleType.Manager), ("elif", RoleType.Staff), ("can", RoleType.Staff) })
        {
            var role = new Role { Type = type, Name = name };
            var u = new User { TenantId = _t, FullName = name, Email = name + "@x.com", PasswordHash = "x", IsActive = true, HourlyRateOverride = 100 };
            _db.AddRange(role, u, new UserRole { TenantId = _t, UserId = u.Id, Role = role });
            if (type != RoleType.Owner) _db.Add(new UserBranch { TenantId = _t, UserId = u.Id, BranchId = _branch.Id });
            _id[name] = u.Id;
        }
        _db.SaveChanges();
    }

    private ShiftDbContext Context(Guid tenant) => new(new DbContextOptionsBuilder<ShiftDbContext>().UseInMemoryDatabase(_store).Options,
        new FakeTenantProvider { CurrentTenantId = tenant });

    private FakeCurrentUserProvider As(string who) { _cu.CurrentUserId = _id[who]; return _cu; }
    private async Task Buttons() { _settings.RequireQrClock = false; await _db.SaveChangesAsync(); }

    private Task In(string who, ClockMethod method = ClockMethod.QR)
        => new ClockInHandler(_db, As(who), new FakeClockQrService()).Handle(new(_branch.Id, method, method == ClockMethod.QR ? "ok" : null), default);
    private Task Out(string who, ClockMethod method = ClockMethod.QR)
        => new ClockOutHandler(_db, As(who), new FakeClockQrService()).Handle(method == ClockMethod.QR ? new("ok") : new(Request: method == ClockMethod.Request), default);
    private Guid TypeId(string name) => _db.BreakTypes.Single(t => t.Name == name && t.IsActive).Id;
    private Guid Meal => TypeId("Yemek molası");
    private Guid Short => TypeId("Kısa mola");
    private Task<BreakResult> Start(string who, ClockMethod method = ClockMethod.Request, string? note = null, Guid? type = null)
        => new StartBreakHandler(_db, As(who)).Handle(method == ClockMethod.QR
            ? new(ClockMethod.Screen, BreakTypeId: type ?? Meal) { Code = new(null) } : new(method, note, type ?? Meal), default);
    private Task<BreakResult> End(string who, ClockMethod method = ClockMethod.Request)
        => new EndBreakHandler(_db, As(who)).Handle(method == ClockMethod.QR ? new(ClockMethod.Screen) { Code = new(null) } : new(method), default);
    private Task Cancel(string who) => new CancelBreakRequestHandler(_db, As(who)).Handle(new(), default);
    private Task Decide(Guid id, bool approve, string? note = null)
        => new DecideClockBreakHandler(_db, As("mudur")).Handle(new(id, approve, note), default);
    private Task<Guid> Save(Guid? record, Guid? id, DateTime start, DateTime? end, bool canSelf = false)
        => new SaveClockBreakHandler(_db, As("mudur")).Handle(new(record, id, start, end, "Kağıtta yazıyor", canSelf, id is null ? Meal : null), default);
    private Task Correct(TimeClock t, DateTime checkIn, DateTime? checkOut)
        => new CorrectTimeClockHandler(_db, As("mudur")).Handle(new(t.Id, checkIn, checkOut, "Düzeltme"), default);

    private async Task<TimeClock> Last(string who = "elif") => await _db.TimeClocks.IgnoreQueryFilters([TimeClock.RejectedFilter])
        .Where(t => t.UserId == _id[who]).OrderByDescending(t => t.CreatedAt).FirstAsync();
    private Task<List<ClockBreak>> Breaks() => _db.ClockBreaks.OrderBy(b => b.CreatedAt).ToListAsync();
    private Task<List<Notification>> Sent(NotificationType type) => _db.Notifications.Where(n => n.Type == type).ToListAsync();
    private async Task<List<TimeClockDto>> List(bool pending = false, Guid? branch = null)
        => [.. await new ListTimeClocksHandler(_db, As("sahip")).Handle(new(false, branch, null, null, PendingOnly: pending), default)];

    private async Task<TimeClock> Record(string who, DateTime checkIn, DateTime? checkOut, Guid? branch = null)
    {
        var t = new TimeClock { TenantId = _t, UserId = _id[who], BranchId = branch ?? _branch.Id, CheckInTime = checkIn, CheckOutTime = checkOut, Method = ClockMethod.QR };
        _db.Add(t);
        await _db.SaveChangesAsync();
        return t;
    }

    private async Task<ClockBreak> Break(TimeClock t, DateTime start, DateTime? end, bool endPending = false,
        BreakDeduction deduction = BreakDeduction.All, int planned = 60)
    {
        var b = new ClockBreak
        {
            TenantId = _t, TimeClockId = t.Id, UserId = t.UserId, StartTime = start, EndTime = end, EndPending = endPending,
            TypeName = "Yemek molası", PlannedMinutes = planned, Deduction = deduction
        };
        _db.Add(b);
        await _db.SaveChangesAsync();
        return b;
    }

    // ── Yöntem ──
    [Fact]
    public async Task Yalniz_Qr_Modunda_Dugmeyle_Hicbir_Islem_Yapilamaz()
    {
        await Assert.ThrowsAsync<InvalidOperationException>(() => In("elif", ClockMethod.Manual));
        await In("elif");
        await Assert.ThrowsAsync<InvalidOperationException>(() => Out("elif", ClockMethod.Manual));
        await Assert.ThrowsAsync<InvalidOperationException>(() => Start("elif", ClockMethod.Manual));
        await Start("elif", ClockMethod.QR);
        await Assert.ThrowsAsync<InvalidOperationException>(() => End("elif", ClockMethod.Manual));
        await End("elif", ClockMethod.QR);
        Assert.Empty(await _db.Notifications.ToListAsync()); // QR ile mola onaysız, bildirimsiz
        Assert.False((await Breaks()).Single().EndPending);
    }

    [Fact]
    public async Task Dugmeler_Modunda_Her_Islem_Onaya_Duser_Sahibinki_Dusmez()
    {
        await Buttons();
        await In("elif", ClockMethod.Manual);
        Assert.True((await Last()).CheckInPending);
        Assert.Contains("elif düğmeyle giriş yaptı", (await Sent(NotificationType.ClockRequested))[0].Message);
        var rest = await Start("elif", ClockMethod.Manual);
        Assert.True(rest is { Waiting: true, StartTime: null });
        await Decide(rest.BreakId, true);
        Assert.True((await End("elif", ClockMethod.Manual)).EndPending);
        await Out("elif", ClockMethod.Manual);
        Assert.True((await Last()).CheckOutPending);

        await In("sahip", ClockMethod.Manual);
        Assert.False((await Start("sahip", ClockMethod.Manual)).Waiting);
        Assert.False((await End("sahip", ClockMethod.Manual)).EndPending);
        await Out("sahip", ClockMethod.Manual);
        Assert.False((await Last("sahip")).CheckInPending || (await Last("sahip")).CheckOutPending);
    }

    // ── İstek, ret, geri alma ──
    [Fact]
    public async Task Mola_Onaylandigi_Anda_Baslar_Ikinci_Mola_Olmaz()
    {
        await In("elif");
        var asked = await Start("elif", note: " Başım ağrıyor ");
        var rest = (await Breaks()).Single();
        Assert.NotNull(rest.RequestedAt);
        Assert.Null(rest.StartTime);
        Assert.Matches(@"^elif molaya çıkmak istiyor: .+, \d+ dk\. Saat \d\d:\d\d\. Not: Başım ağrıyor$",
            (await Sent(NotificationType.BreakRequested)).First(n => n.UserId == _id["mudur"]).Message);
        await Assert.ThrowsAsync<InvalidOperationException>(() => Start("elif"));
        await Assert.ThrowsAsync<InvalidOperationException>(() => End("elif"));
        Assert.True(Assert.Single(Assert.Single(await List(pending: true)).Breaks).Waiting);

        rest.RequestedAt = _now.AddMinutes(-20);
        await _db.SaveChangesAsync();
        var before = BusinessTime.Now();
        await Decide(asked.BreakId, true);
        Assert.True(rest.StartTime >= before); // istek anında değil, onay anında
        Assert.Equal(_id["mudur"], rest.DecidedByUserId);
        await Assert.ThrowsAsync<InvalidOperationException>(() => Decide(asked.BreakId, true)); // ikinci karar yok
        await Assert.ThrowsAsync<InvalidOperationException>(() => Cancel("elif"));
        await Assert.ThrowsAsync<InvalidOperationException>(() => Start("elif", ClockMethod.QR));
    }

    [Fact]
    public async Task Ret_Molayi_Baslatmaz_Vazgecilen_Istek_Silinir()
    {
        await In("elif");
        var first = await Start("elif");
        await Decide(first.BreakId, false, "Yoğunluk var");
        Assert.Null((await Breaks()).Single().StartTime);
        Assert.Contains("Yoğunluk var", (await Sent(NotificationType.BreakDecided)).Single().Message);

        await Start("elif"); // reddedilen yeni isteğe engel değil
        await Cancel("elif");
        Assert.Single(await Breaks());
        await Assert.ThrowsAsync<InvalidOperationException>(() => Cancel("elif"));
    }

    [Fact]
    public async Task Kodsuz_Donus_Onay_Bekler_Reddedilemez()
    {
        await In("elif");
        await Start("elif", ClockMethod.QR);
        var rest = (await Breaks()).Single();
        rest.StartTime = _now.AddMinutes(-30);
        await _db.SaveChangesAsync();
        var result = await End("elif");
        Assert.Equal((30, true), (result.BreakMinutes, result.EndPending));
        Assert.Contains("Molası 30 dakika sürdü. Onayını bekliyor.", (await Sent(NotificationType.BreakRequested))[0].Message);
        await Assert.ThrowsAsync<InvalidOperationException>(() => Decide(rest.Id, false, "x"));
        Assert.Single(await List(pending: true));
        await Decide(rest.Id, true);
        Assert.False(rest.EndPending);
        Assert.Empty(await List(pending: true));
    }

    [Fact]
    public async Task Moladayken_Cikis_Molayi_Kapatir_Ve_Onaya_Dusurur_Tek_Bildirim()
    {
        await In("elif");
        await Start("elif", ClockMethod.QR);
        await Out("elif"); // QR ile çıksa bile dönüş onay bekler
        var t = await Last();
        var rest = (await Breaks()).Single();
        Assert.Equal((t.CheckOutTime, true), (rest.EndTime, rest.EndPending));
        var sent = await _db.Notifications.Where(n => n.UserId == _id["mudur"]).ToListAsync();
        Assert.Contains("Moladan dönüşü yazılmamış", Assert.Single(sent).Message);
        Assert.False(t.CheckOutPending);

        await Buttons();
        await In("can", ClockMethod.Manual);
        await Out("can", ClockMethod.Manual);
        Assert.Equal(2, (await Sent(NotificationType.ClockRequested)).Count(n => n.UserId == _id["mudur"]));
    }

    [Fact]
    public async Task Cikis_Bekleyen_Istegi_Siler()
    {
        await In("elif");
        await Start("elif");
        await Out("elif");
        Assert.Empty(await Breaks());
    }

    [Fact]
    public async Task Girisin_Reddi_Istegi_Siler_Acik_Molayi_Kapatir()
    {
        await In("elif", ClockMethod.Request);
        await Start("elif", ClockMethod.QR);
        await In("can", ClockMethod.Request);
        await Start("can");
        foreach (var who in new[] { "elif", "can" })
            await new DecideClockRequestHandler(_db, As("mudur")).Handle(new((await Last(who)).Id, false, "Gelmedi"), default);
        var rest = Assert.Single(await Breaks());
        Assert.True(rest is { EndTime: not null, EndPending: false });
    }

    [Fact]
    public async Task Mola_Kaydi_Kapaliyken_Yeni_Mola_Yok_Acik_Mola_Bitirilir()
    {
        await In("elif");
        await Start("elif", ClockMethod.QR);
        await new UpdateClockModeHandler(_db).Handle(new(true, false), default);
        await End("elif", ClockMethod.QR);
        var e = await Assert.ThrowsAsync<InvalidOperationException>(() => Start("elif", ClockMethod.QR));
        Assert.Equal("Bu işletmede mola kaydı kapalı.", e.Message);
        var rule = await new ClockRuleHandler(_db, As("elif")).Handle(new(), default);
        Assert.Equal((true, false, true, true), (rule.RequireQr, rule.TrackBreaks, rule.NeedsApproval, rule.BreakNeedsApproval));
        Assert.False((await new ClockRuleHandler(_db, As("sahip")).Handle(new(), default)).NeedsApproval);
    }

    // ── Okutma ──
    private Task<ScanClockResult> Scan(string who, string? action = null, string? ticket = null, Guid? branch = null, string token = "ok", Guid? type = null)
        => new ScanClockHandler(_db, As(who), new FakeClockQrService(), new Sender(this))
            .Handle(new(branch ?? _branch.Id, ticket is null ? token : null, action, ticket, type), default);

    // Okutmanın içeride çağırdığı komutlar.
    private sealed class Sender(ClockBreakTests t) : MediatR.IMediator
    {
        public async Task<TResponse> Send<TResponse>(MediatR.IRequest<TResponse> request, CancellationToken ct = default)
        {
            var qr = new FakeClockQrService();
            object result = request switch
            {
                ClockInCommand c => await new ClockInHandler(t._db, t._cu, qr).Handle(c, ct),
                ClockOutCommand c => await new ClockOutHandler(t._db, t._cu, qr).Handle(c, ct),
                StartBreakCommand c => await new StartBreakHandler(t._db, t._cu).Handle(c, ct),
                EndBreakCommand c => await new EndBreakHandler(t._db, t._cu).Handle(c, ct),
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

    // 30 saniye korumasını geçmek için kayıtlı saatleri geriye al.
    private async Task Age()
    {
        foreach (var t in await _db.TimeClocks.ToListAsync())
        {
            t.CheckInTime = t.CheckInTime.AddMinutes(-1);
            t.CheckOutTime = t.CheckOutTime?.AddMinutes(-1);
        }
        foreach (var b in await _db.ClockBreaks.ToListAsync())
        {
            b.StartTime = b.StartTime?.AddMinutes(-1);
            b.EndTime = b.EndTime?.AddMinutes(-1);
        }
        await _db.SaveChangesAsync();
    }

    [Fact]
    public async Task Okutma_Niyete_Gore_Calisir_Secim_Hicbir_Sey_Yazmaz()
    {
        await Assert.ThrowsAsync<InvalidOperationException>(() => Scan("elif", "break")); // dışarıdayken
        await Assert.ThrowsAsync<InvalidOperationException>(() => Scan("elif", "out"));
        Assert.Equal("in", (await Scan("elif")).Action);
        await Assert.ThrowsAsync<InvalidOperationException>(() => Scan("elif", "break")); // 30 sn koruması
        await Age();

        var stamp = (await Last()).UpdatedAt;
        var choose = await Scan("elif");
        Assert.Equal("choose", choose.Action);
        Assert.NotNull(choose.Ticket);
        Assert.Equal((stamp, 0, (DateTime?)null), ((await Last()).UpdatedAt, (await Breaks()).Count, (await Last()).CheckOutTime));
        await Assert.ThrowsAsync<InvalidOperationException>(() => Scan("elif", "back"));
        await Assert.ThrowsAsync<InvalidOperationException>(() => Scan("elif", token: "bayat"));

        var missing = await Assert.ThrowsAsync<InvalidOperationException>(() => Scan("elif", "break", choose.Ticket));
        Assert.Equal("Mola türünü seç.", missing.Message); // iki etkin tür var
        Assert.Equal("break", (await Scan("elif", "break", choose.Ticket, type: Short)).Action);
        Assert.Equal(("Kısa mola", 15, BreakDeduction.None), (await Breaks()).Select(b => (b.TypeName, b.PlannedMinutes, b.Deduction)).Single());
        await Assert.ThrowsAsync<InvalidOperationException>(() => Scan("elif", "back")); // mola da korumaya sayılır
        await Age();
        var used = await Assert.ThrowsAsync<InvalidOperationException>(() => Scan("elif", "out", choose.Ticket)); // bir kez
        Assert.Equal("Süre doldu. Kodu yeniden okut.", used.Message);
        await Assert.ThrowsAsync<InvalidOperationException>(() => Scan("elif", "break")); // zaten molada

        var back = await Scan("elif");
        Assert.Equal(("back", 1), (back.Action, back.BreakMinutes));
        await Age();
        var again = await Scan("elif");
        await Assert.ThrowsAsync<InvalidOperationException>(() => Scan("can", "out", again.Ticket));          // başka kişi
        await Assert.ThrowsAsync<InvalidOperationException>(() => Scan("elif", "out", again.Ticket, _other.Id)); // başka şube
        Assert.Equal("out", (await Scan("elif", "out", again.Ticket)).Action);
    }

    [Fact]
    public async Task Kayit_Degisirse_Bilet_Gecmez_Mola_Kapaliyken_Okutma_Cikis_Yapar()
    {
        await Scan("elif");
        await Age();
        var choose = await Scan("elif");
        await Start("elif"); // biletten sonra işlem
        await Cancel("elif");
        await Assert.ThrowsAsync<InvalidOperationException>(() => Scan("elif", "out", choose.Ticket));

        _settings.TrackBreaks = false;
        await _db.SaveChangesAsync();
        await Assert.ThrowsAsync<InvalidOperationException>(() => Scan("elif", "break"));
        Assert.Equal("out", (await Scan("elif")).Action);
    }

    [Fact]
    public void Bilet_Iki_Dakika_Gecer_Kisiye_Ve_Subeye_Baglidir()
    {
        var clock = new Clock();
        var qr = new ClockQrService(new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?> { ["Jwt:Key"] = new string('k', 40) }).Build(), clock);
        var (user, branch, record, opener) = (Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid());
        var ticket = qr.IssueTicket(user, branch, record, 42, opener);
        Assert.Equal(new(record, 42, opener), qr.ReadTicket(user, branch, ticket));
        Assert.Null(qr.ReadTicket(Guid.NewGuid(), branch, ticket));
        Assert.Null(qr.ReadTicket(user, Guid.NewGuid(), ticket));
        Assert.Null(qr.ReadTicket(user, branch, ticket.Replace(".42.", ".43.")));
        Assert.Null(qr.Read(branch, ticket)); // bilet QR kodu yerine geçmez
        Assert.Null(qr.ReadTicket(user, branch, "bozuk"));
        clock.Now = clock.Now.AddSeconds(119);
        Assert.NotNull(qr.ReadTicket(user, branch, ticket));
        clock.Now = clock.Now.AddSeconds(3);
        Assert.Null(qr.ReadTicket(user, branch, ticket));
    }

    private sealed class Clock : TimeProvider
    {
        public DateTimeOffset Now = DateTimeOffset.UtcNow;
        public override DateTimeOffset GetUtcNow() => Now;
    }

    [Fact]
    public void Istemci_Kod_Kaynagini_Yazamaz()
    {
        var json = """{"method":2,"code":{"openedBy":null}}""";
        var web = new System.Text.Json.JsonSerializerOptions(System.Text.Json.JsonSerializerDefaults.Web);
        Assert.Null(System.Text.Json.JsonSerializer.Deserialize<ClockOutCommand>(json, web)!.Code);
        Assert.Null(System.Text.Json.JsonSerializer.Deserialize<StartBreakCommand>(json, web)!.Code);
        Assert.False(new StartBreakValidator().Validate(new StartBreakCommand(ClockMethod.QR)).IsValid);
        Assert.False(new EndBreakValidator().Validate(new EndBreakCommand(ClockMethod.Screen)).IsValid);
        Assert.False(new Shift.Application.Features.TimeClocks.Scan.ScanClockValidator().Validate(new ScanClockCommand(Guid.NewGuid(), null, "back", "x")).IsValid);
    }

    // ── Yetki ──
    [Fact]
    public async Task Yonetici_Kendi_Molasina_Karar_Veremez_Baska_Isletme_Goremez()
    {
        (await _db.Users.SingleAsync(u => u.Id == _id["sahip"])).RunsDailyWork = true;
        await _db.SaveChangesAsync();
        await In("mudur");
        var own = await Start("mudur");
        var policy = new AccessPolicy(_db, _cu);
        As("mudur");
        await Assert.ThrowsAsync<ForbiddenAccessException>(() => policy.CheckAsync(new DecideClockBreakCommand(own.BreakId, true), default));
        await Assert.ThrowsAsync<ForbiddenAccessException>(() => policy.CheckAsync(new DeleteClockBreakCommand(own.BreakId, "x"), default));
        await Assert.ThrowsAsync<ForbiddenAccessException>(() => policy.CheckAsync(new SaveClockBreakCommand(null, own.BreakId, _now, null, "x"), default));
        As("sahip");
        await policy.CheckAsync(new DecideClockBreakCommand(own.BreakId, true), default);

        var foreign = Context(Guid.NewGuid());
        await Assert.ThrowsAsync<KeyNotFoundException>(() => new DecideClockBreakHandler(foreign, _cu).Handle(new(own.BreakId, true), default));
        await Assert.ThrowsAsync<KeyNotFoundException>(() => new DeleteClockBreakHandler(foreign, _cu).Handle(new(own.BreakId, "x"), default));
        var record = (await Last("mudur")).Id;
        await Assert.ThrowsAsync<KeyNotFoundException>(() => new SaveClockBreakHandler(foreign, _cu).Handle(new(record, null, _now, null, "x"), default));
        Assert.Empty(await foreign.ClockBreaks.ToListAsync());
    }

    [Fact]
    public async Task Yontemi_Yalniz_Izni_Olan_Degistirir_Mesai_Ayari_Degistiremez()
    {
        var custom = new CustomRole { TenantId = _t, Name = "Şef", Permissions = Permission.ClockSettings.Complete() };
        var chef = new User { TenantId = _t, FullName = "sef", Email = "sef@x.com", PasswordHash = "x", IsActive = true, CustomRoleId = custom.Id };
        var role = new Role { Type = RoleType.Custom, Name = "Özel" };
        _db.AddRange(custom, chef, role, new UserRole { TenantId = _t, UserId = chef.Id, Role = role });
        await _db.SaveChangesAsync();
        _id["sef"] = chef.Id;
        Assert.True(custom.Permissions.HasFlag(Permission.TimeClock));
        Assert.False(Permissions.Of(RoleType.Manager).HasFlag(Permission.ClockSettings));
        Assert.Equal(Permissions.All, Permissions.Of(RoleType.Manager) | Permission.ClockSettings | Permission.Documents);
        Assert.True(Permissions.Of(RoleType.Owner).HasFlag(Permission.ClockSettings));

        var command = new UpdateClockModeCommand(false, false);
        foreach (var who in new[] { "mudur", "elif" })
        {
            As(who);
            await Assert.ThrowsAsync<ForbiddenAccessException>(() => new AccessPolicy(_db, _cu).CheckAsync(command, default));
        }
        foreach (var who in new[] { "sahip", "sef" }) { As(who); await new AccessPolicy(_db, _cu).CheckAsync(command, default); }

        await new UpdateClockModeHandler(_db).Handle(command, default);
        var dto = await new UpdateOvertimeSettingsHandler(_db).Handle(
            new UpdateOvertimeSettingsCommand(45, 1.5m, 1, "20:00", "06:00", 1, 1, 5, 5, 0, 0, 30, false, false), default);
        Assert.Equal((false, false), (dto.RequireQrClock, dto.TrackBreaks));
    }

    [Fact]
    public void Suresi_Biten_Isletmede_Mola_Bitirilir_Yenisi_Baslamaz()
    {
        Assert.False(SubscriptionGate.Closes(new EndBreakCommand(ClockMethod.Request)));
        Assert.False(SubscriptionGate.Closes(new CancelBreakRequestCommand()));
        Assert.True(SubscriptionGate.Closes(new StartBreakCommand(ClockMethod.Request)));
    }

    // ── Ücret ──
    private async Task<(double Paid, int Break, decimal Total)> Pay(Guid? branch = null)
    {
        var row = (await List(branch: branch)).OrderBy(r => r.CheckInTime).First();
        var sum = await new OvertimeCalculator(_db).CalculateForUserAsync(_id["elif"], new(2026, 6, 1), new(2026, 6, 7), default);
        return (row.PaidMinutes!.Value, row.BreakMinutes, sum.TotalHours);
    }

    [Fact]
    public async Task Kayitli_Mola_Ile_Otomatik_Molanin_Buyugu_Dusulur()
    {
        (_settings.AutoBreakAfterHours, _settings.AutoBreakMinutes, _settings.ClockRoundingMinutes) = (6, 60, 15);
        // Vardiya 09-17; giriş 09:04 (tolerans: 09:00'dan), geç çıkış 18:00 onaysız (17:00'ye kadar).
        var t = await Record("elif", Day.AddMinutes(4), Day.AddHours(9));
        var shift = new Shift.Domain.Entities.Shift { TenantId = _t, BranchId = _branch.Id, PositionId = Guid.NewGuid(), UserId = _id["elif"], StartTime = Day, EndTime = Day.AddHours(8), Status = ShiftStatus.Published };
        _db.Add(shift);
        t.ShiftId = shift.Id;
        t.LateLeaveFrom = Day.AddHours(8);
        await _db.SaveChangesAsync();
        Assert.Equal((420d, 60, 7m), await Pay()); // molasız: otomatik

        await Break(t, Day.AddHours(3), Day.AddHours(3).AddMinutes(20).AddSeconds(50));
        await Break(t, Day.AddHours(7).AddMinutes(50), Day.AddHours(8).AddMinutes(30), endPending: true); // 10 dk'sı ücrete esas
        Assert.Equal((420d, 60, 7m), await Pay()); // kayıtlı 30 < otomatik 60

        await Break(t, Day.AddHours(5), Day.AddHours(6));
        Assert.Equal((390d, 90, 6.5m), await Pay()); // kayıtlı 90 > otomatik 60

        foreach (var b in await Breaks()) b.Deduction = BreakDeduction.None; // ücretli mola: yalnız otomatik kalır
        await _db.SaveChangesAsync();
        Assert.Equal((420d, 60, 7m), await Pay());
    }

    [Fact]
    public async Task Bir_Dakikalik_Mola_Otomatik_Molayi_Kaldirmaz()
    {
        (_settings.AutoBreakAfterHours, _settings.AutoBreakMinutes) = (6, 30);
        var t = await Record("elif", Day, Day.AddHours(8));
        await Break(t, Day.AddHours(3), Day.AddHours(3).AddMinutes(1));
        Assert.Equal((450d, 30, 7.5m), await Pay());
    }

    [Fact]
    public void Fark_En_Uzun_Kayittan_Kalan_Sureyi_Asmadan_Dusulur()
    {
        var u = Guid.NewGuid();
        var rules = new ClockPayRules(0, 0, 0, 6m, 180);
        // 4 sa (230 dk'sı mola) + 3 sa: eşik brüt 7 saatle aşılır; kayıtlı 230 > otomatik 180.
        Assert.Equal([230, 0], PaidTime.DailyBreaks([(u, Day, Day.AddHours(4), 230), (u, Day.AddHours(5), Day.AddHours(8), null)], rules));
        // Fark 160: en uzun kayıtta 10 dk yer var, kalanı ötekinden.
        Assert.Equal([240, 150], PaidTime.DailyBreaks([(u, Day, Day.AddHours(4), 230), (u, Day.AddHours(5), Day.AddHours(8), null)],
            rules with { AutoBreakMinutes = 390 }));
    }

    [Fact]
    public async Task Sube_Suzgeci_Mola_Hesabini_Degistirmez()
    {
        (_settings.AutoBreakAfterHours, _settings.AutoBreakMinutes) = (6, 60);
        await Record("elif", Day, Day.AddHours(7));
        var second = await Record("elif", Day.AddHours(8), Day.AddHours(10), _other.Id);
        await Break(second, Day.AddHours(9), Day.AddHours(9).AddMinutes(15));
        // Gün 9 saat: otomatik 60; 15 dk kayıtlı kendi kaydından, 45 dk fark en uzun kayıttan.
        var main = Assert.Single(await List(branch: _branch.Id));
        var other = Assert.Single(await List(branch: _other.Id));
        Assert.Equal((375d, 45, 105d, 15), (main.PaidMinutes!.Value, main.BreakMinutes, other.PaidMinutes!.Value, other.BreakMinutes));
        Assert.Equal(8m, (await Pay()).Total);
    }

    [Fact]
    public async Task Sifir_Dakikalik_Mola_Onay_Donus_Ve_Hesapta_Sorun_Cikarmaz()
    {
        await In("elif");
        var asked = await Start("elif");
        await Decide(asked.BreakId, true);
        Assert.InRange((await End("elif")).BreakMinutes!.Value, 0, 0);
        var rest = (await Breaks()).Single();
        rest.EndTime = rest.StartTime;
        await _db.SaveChangesAsync();
        await Decide(rest.Id, true);
        await Out("elif");
        Assert.Equal(0, Assert.Single(await List()).BreakMinutes);
        var t = await Last();
        await new OvertimeCalculator(_db).CalculateForUserAsync(t.UserId, DateOnly.FromDateTime(t.CheckInTime), DateOnly.FromDateTime(t.CheckInTime), default);
    }

    [Fact]
    public async Task Cikis_Onayi_Cikisla_Kapanan_Molayi_Da_Onaylar()
    {
        await Buttons();
        await In("elif", ClockMethod.Manual);
        await Start("elif", ClockMethod.QR);
        await Out("elif", ClockMethod.Manual);
        var t = await Last();
        await new DecideClockRequestHandler(_db, As("mudur")).Handle(new(t.Id, true), default);
        var rest = (await Breaks()).Single();
        Assert.Equal((false, _id["mudur"]), (rest.EndPending, rest.DecidedByUserId!.Value));
        Assert.Contains("Çıkışla kapanan molan da onaylandı", Assert.Single(await Sent(NotificationType.ClockRequestDecided)).Message);
        Assert.Empty(await Sent(NotificationType.BreakDecided));
        Assert.Empty(await List(pending: true));
    }

    [Fact]
    public async Task Bekleyen_Istek_Kod_Okutulunca_Hemen_Baslar_Giris_Duzeltmesi_Istegi_Silmez()
    {
        await In("elif");
        var t = await Last();
        t.CheckInTime = _now.AddHours(-3);
        await _db.SaveChangesAsync();
        var asked = await Start("elif");
        await Correct(t, _now.AddHours(-4), null);
        Assert.Single(await Breaks());

        var started = await Start("elif", ClockMethod.QR);
        var rest = Assert.Single(await Breaks());
        Assert.Equal((asked.BreakId, false), (started.BreakId, started.Waiting));
        Assert.True(rest is { StartTime: not null, RequestedAt: not null, StartMethod: ClockMethod.Screen });
        await Assert.ThrowsAsync<InvalidOperationException>(() => Decide(asked.BreakId, true));

        await End("elif", ClockMethod.QR);
        await Start("elif");
        await Correct(t, _now.AddHours(-4), BusinessTime.Now());
        Assert.Single(await Breaks()); // çıkış yazılınca bekleyen istek düşer
    }

    // ── Dönem ──
    [Fact]
    public async Task Bekleyen_Donus_Donemi_Kapatmaz_Bekleyen_Istek_Kapatmaya_Engel_Degil()
    {
        var t = await Record("elif", Day, Day.AddHours(8));
        var rest = await Break(t, Day.AddHours(3), Day.AddHours(4), endPending: true);
        var close = new CloseOvertimePeriodHandler(_db, new OvertimeCalculator(_db), As("sahip"));
        var period = new CloseOvertimePeriodCommand(_id["elif"], new(2026, 6, 1), new(2026, 6, 30));
        Assert.Contains("Onay bekleyen", (await Assert.ThrowsAsync<InvalidOperationException>(() => close.Handle(period, default))).Message);
        var ready = await new MonthReadinessHandler(_db, As("sahip"), new OvertimeCalculator(_db)).Handle(new(new(2026, 6, 1)), default);
        Assert.Contains("elif", System.Text.Json.JsonSerializer.Serialize(ready.PendingClock));

        (rest.StartTime, rest.EndTime, rest.EndPending, rest.RequestedAt) = (null, null, false, Day); // yalnız yanıtsız istek
        await _db.SaveChangesAsync();
        ready = await new MonthReadinessHandler(_db, As("sahip"), new OvertimeCalculator(_db)).Handle(new(new(2026, 6, 1)), default);
        Assert.Empty(ready.PendingClock);
        Assert.Single(await List(pending: true));
        await close.Handle(period, default);
    }

    // ── Elle düzeltme ──
    [Fact]
    public async Task Duzeltme_Molayla_Cakisinca_Reddedilir()
    {
        var t = await Record("elif", Day, null);
        var rest = await Break(t, Day.AddHours(3), null);
        Assert.StartsWith("Moladan dönüşü yazılmamış", (await Assert.ThrowsAsync<InvalidOperationException>(() => Correct(t, Day, Day.AddHours(8)))).Message);
        await Save(null, rest.Id, Day.AddHours(3), Day.AddHours(4));
        await Correct(t, Day, Day.AddHours(8));
        Assert.StartsWith("Bu kaydın molası", (await Assert.ThrowsAsync<InvalidOperationException>(() => Correct(t, Day.AddHours(3.5), Day.AddHours(8)))).Message);
        await Assert.ThrowsAsync<InvalidOperationException>(() => Correct(t, Day, Day.AddHours(3.5)));

        rest.EndPending = true;
        await _db.SaveChangesAsync();
        await Correct(t, Day, Day.AddHours(9));
        Assert.True(rest.EndPending); // saat düzeltmek mola onayı değildir
    }

    [Fact]
    public async Task Elle_Mola_Kaydin_Icinde_Ve_Cakismadan_Yazilir()
    {
        var t = await Record("elif", Day.AddSeconds(30), Day.AddHours(8));
        foreach (var (start, end) in new (DateTime, DateTime?)[]
                 { (Day.AddHours(-1), Day.AddHours(1)), (Day.AddHours(7), Day.AddHours(9)), (Day.AddHours(1), null), (_now.AddDays(1), _now.AddDays(1).AddHours(1)) })
            await Assert.ThrowsAsync<InvalidOperationException>(() => Save(t.Id, null, start, end));
        var id = await Save(t.Id, null, Day, Day.AddHours(1));
        await Assert.ThrowsAsync<InvalidOperationException>(() => Save(t.Id, null, Day.AddMinutes(30), Day.AddHours(2)));
        await Save(t.Id, null, Day.AddHours(1), Day.AddHours(2)); // bitişik olur
        var rest = await _db.ClockBreaks.SingleAsync(b => b.Id == id);
        Assert.True(rest is { StartMethod: ClockMethod.Added, EndMethod: ClockMethod.Added, CorrectionNote: "Kağıtta yazıyor" });
        Assert.Equal(2, (await Sent(NotificationType.ClockCorrected)).Count);

        await new DeleteClockBreakHandler(_db, As("mudur")).Handle(new(id, "Yanlış", false), default);
        Assert.Single(await Breaks());
        var mine = await Record("mudur", Day, Day.AddHours(8));
        await Assert.ThrowsAsync<ForbiddenAccessException>(() => Save(mine.Id, null, Day.AddHours(1), Day.AddHours(2)));
    }

    [Fact]
    public async Task Bekleyen_Istege_Saat_Yazilinca_Molaya_Doner_Reddedilene_Yazilmaz()
    {
        await In("elif");
        (await Last()).CheckInTime = _now.AddHours(-3);
        await _db.SaveChangesAsync();
        var asked = await Start("elif");
        await Save(null, asked.BreakId, _now.AddHours(-1), _now.AddMinutes(-30));
        var rest = (await Breaks()).Single();
        Assert.Equal((ClockMethod.Request, _id["mudur"]), (rest.StartMethod, rest.DecidedByUserId));

        var second = await Start("elif");
        await Decide(second.BreakId, false);
        await Assert.ThrowsAsync<InvalidOperationException>(() => Save(null, second.BreakId, _now.AddMinutes(-20), _now.AddMinutes(-10)));
    }

    // ── Mola türleri ──
    private Task SaveTypes(params BreakTypeInput[] items) => new SaveBreakTypesHandler(_db).Handle(new(items), default);
    private async Task<BreakTypeInput[]> Types() => [.. (await _db.BreakTypes.Where(t => t.IsActive).OrderBy(t => t.SortOrder).ToListAsync())
        .Select(t => new BreakTypeInput(t.Id, t.Name, t.Minutes, t.Deduction))];

    [Fact]
    public async Task Tur_Degisse_Ya_Da_Silinse_Suren_Ve_Eski_Mola_Degismez()
    {
        await In("elif");
        var shortId = Short;
        await Start("elif", ClockMethod.QR, type: shortId);
        var types = await Types();
        await SaveTypes(types[0], types[1] with { Name = "Sigara", Minutes = 5, Deduction = BreakDeduction.All });
        var rest = (await Breaks()).Single();
        Assert.Equal((shortId, "Kısa mola", 15, BreakDeduction.None), (rest.BreakTypeId!.Value, rest.TypeName, rest.PlannedMinutes, rest.Deduction));
        await SaveTypes(types[0]); // silinen tür pasif olur
        Assert.False((await _db.BreakTypes.SingleAsync(t => t.Id == shortId)).IsActive);
        Assert.Equal("Kısa mola", rest.TypeName);

        // Aynı (artık pasif) tür kimliğiyle saat düzeltmek kopyaya dokunmaz.
        var t = await Last();
        t.CheckInTime = _now.AddHours(-3);
        await _db.SaveChangesAsync();
        await new SaveClockBreakHandler(_db, As("mudur")).Handle(new(null, rest.Id, _now.AddHours(-1), _now.AddMinutes(-30), "x", false, shortId), default);
        Assert.Equal(("Kısa mola", BreakDeduction.None), (rest.TypeName, rest.Deduction));
        // Türü değiştirmek de düzeltmedir; kesinti yeni türden gelir, deduct onu ezer.
        await new SaveClockBreakHandler(_db, As("mudur")).Handle(new(null, rest.Id, rest.StartTime!.Value, rest.EndTime, "x", false, Meal), default);
        Assert.Equal(("Yemek molası", 60, BreakDeduction.All), (rest.TypeName, rest.PlannedMinutes, rest.Deduction));
        await new SaveClockBreakHandler(_db, As("mudur")).Handle(new(null, rest.Id, rest.StartTime!.Value, rest.EndTime, "x", false, null, false), default);
        Assert.Equal(("Yemek molası", BreakDeduction.None), (rest.TypeName, rest.Deduction));
    }

    [Fact]
    public async Task Tur_Secimi_Tek_Turde_Bos_Gecer_Pasif_Ve_Baskasinin_Turu_Reddedilir()
    {
        await In("elif");
        var shortId = Short;
        Task<BreakResult> Ask(Guid? type) => new StartBreakHandler(_db, As("elif")).Handle(new(ClockMethod.Request, BreakTypeId: type), default);
        Assert.Equal("Mola türünü seç.", (await Assert.ThrowsAsync<InvalidOperationException>(() => Ask(null))).Message);
        var foreign = BreakType.Defaults(Guid.NewGuid());
        var theirs = Context(foreign[0].TenantId);
        theirs.AddRange(foreign);
        await theirs.SaveChangesAsync();
        const string gone = "Bu mola türü artık yok. Yeniden seç.";
        Assert.Equal(gone, (await Assert.ThrowsAsync<InvalidOperationException>(() => Ask(foreign[0].Id))).Message);
        await SaveTypes((await Types())[0]);
        Assert.Equal(gone, (await Assert.ThrowsAsync<InvalidOperationException>(() => Ask(shortId))).Message);
        Assert.Equal(gone, (await Assert.ThrowsAsync<InvalidOperationException>(() => SaveTypes(new BreakTypeInput(shortId, "Kısa", 10, BreakDeduction.None)))).Message);
        Assert.Equal(gone, (await Assert.ThrowsAsync<InvalidOperationException>(() => SaveTypes(new BreakTypeInput(foreign[0].Id, "Kısa", 10, BreakDeduction.None)))).Message);
        await Ask(null);
        Assert.Equal("Yemek molası", (await Breaks()).Single().TypeName);
    }

    [Fact]
    public async Task Bekleyen_Istek_Kod_Okutulurken_Yeni_Turle_Baslar()
    {
        await In("elif");
        await Start("elif");
        await Start("elif", ClockMethod.QR, type: Short);
        Assert.Equal("Kısa mola", (await Breaks()).Single().TypeName);
    }

    [Fact]
    public void Tur_Listesi_En_Az_Bir_En_Cok_Alti_Ve_Adlar_Tekil()
    {
        var v = new SaveBreakTypesValidator();
        BreakTypeInput Item(string name, int minutes = 10, BreakDeduction d = BreakDeduction.None) => new(null, name, minutes, d);
        string Fail(params BreakTypeInput[] items) => v.Validate(new SaveBreakTypesCommand(items)).Errors[0].ErrorMessage;
        Assert.Equal("Mola kaydını tamamen kapatmak için Molaları da kaydet seçeneğini kaldır.", Fail());
        Assert.Equal("En fazla 6 mola türü olabilir.", Fail([.. Enumerable.Range(1, 7).Select(i => Item("t" + i))]));
        Assert.True(v.Validate(new SaveBreakTypesCommand([.. Enumerable.Range(1, 6).Select(i => Item("t" + i))])).IsValid);
        Assert.Equal("Aynı adda iki mola türü olamaz.", Fail(Item("İkindi"), Item(" ikindi ")));
        Assert.False(v.Validate(new SaveBreakTypesCommand([Item("  ")])).IsValid);
        Assert.False(v.Validate(new SaveBreakTypesCommand([Item(new string('a', 41))])).IsValid);
        Assert.False(v.Validate(new SaveBreakTypesCommand([Item("a", 0)])).IsValid);
        Assert.False(v.Validate(new SaveBreakTypesCommand([Item("a", 241)])).IsValid);
        Assert.False(v.Validate(new SaveBreakTypesCommand([Item("a", 10, (BreakDeduction)3)])).IsValid);
    }

    [Fact]
    public async Task Turler_Sirayla_Kaydedilir_Kural_Yanitinda_Gelir_Yalniz_Izni_Olan_Degistirir()
    {
        var types = await Types();
        await SaveTypes(types[1], new(null, " Sigara ", 5, BreakDeduction.Over), types[0]);
        var rule = await new ClockRuleHandler(_db, As("elif")).Handle(new(), default);
        Assert.Equal(["Kısa mola", "Sigara", "Yemek molası"], rule.BreakTypes.Select(t => t.Name));
        Assert.Equal((5, BreakDeduction.Over), (rule.BreakTypes[1].Minutes, rule.BreakTypes[1].Deduction));
        Assert.Equal(0, rule.ServerNow.Millisecond);
        Assert.InRange((BusinessTime.Now() - rule.ServerNow).TotalSeconds, 0, 5);

        var command = new SaveBreakTypesCommand(types);
        foreach (var who in new[] { "mudur", "elif" })
        {
            As(who);
            await Assert.ThrowsAsync<ForbiddenAccessException>(() => new AccessPolicy(_db, _cu).CheckAsync(command, default));
        }
        As("sahip");
        await new AccessPolicy(_db, _cu).CheckAsync(command, default);
    }

    [Fact]
    public async Task Uc_Kesinti_Bicimi_Liste_Ve_Hesapta_Ayni()
    {
        var t = await Record("elif", Day, Day.AddHours(8));
        await Break(t, Day.AddHours(1), Day.AddHours(1).AddMinutes(20), deduction: BreakDeduction.None);
        Assert.Equal((480d, 0, 8m), await Pay());
        await Break(t, Day.AddHours(3), Day.AddHours(3).AddMinutes(45).AddSeconds(30), deduction: BreakDeduction.Over, planned: 30);
        Assert.Equal((465d, 15, 7.75m), await Pay()); // yalnız aşan 15,5 dk (tam dakika)
        await Break(t, Day.AddHours(5), Day.AddHours(5).AddMinutes(30));
        Assert.Equal((435d, 45, 7.25m), await Pay());
        await Break(t, Day.AddHours(6), Day.AddHours(6).AddMinutes(10), deduction: BreakDeduction.Over, planned: 15); // süresinde döndü
        Assert.Equal((435d, 45, 7.25m), await Pay());
        var rows = Assert.Single(await List()).Breaks;
        Assert.Equal([0, 15, 30, 0], rows.Select(b => b.DeductedMinutes));
        Assert.Equal([20, 30, 60, 15], rows.Select((b, i) => i == 0 ? 20 : b.PlannedMinutes));

        // Otomatik mola düşülecek toplamdan büyükse o geçerli.
        (_settings.AutoBreakAfterHours, _settings.AutoBreakMinutes) = (6, 60);
        await _db.SaveChangesAsync();
        Assert.Equal((420d, 60, 7m), await Pay());
    }

    [Fact]
    public async Task Asan_Kisim_Ucret_Araligiyla_Kesisir()
    {
        var t = await Record("elif", Day, Day.AddHours(9));
        var shift = new Shift.Domain.Entities.Shift { TenantId = _t, BranchId = _branch.Id, PositionId = Guid.NewGuid(), UserId = _id["elif"], StartTime = Day, EndTime = Day.AddHours(8), Status = ShiftStatus.Published };
        _db.Add(shift);
        (t.ShiftId, t.LateLeaveFrom) = (shift.Id, Day.AddHours(8));
        await _db.SaveChangesAsync();
        // 16:40'ta başladı, planlanan 10 dk: aşan 16:50–17:20'nin ücrete esas olan 10 dakikası düşer.
        await Break(t, Day.AddHours(7).AddMinutes(40), Day.AddHours(8).AddMinutes(20), deduction: BreakDeduction.Over, planned: 10);
        Assert.Equal((470d, 10), (await Pay()) is var p ? (p.Paid, p.Break) : default);
    }

    [Fact]
    public async Task Karar_Verirken_Deduct_Yalniz_O_Molayi_Degistirir()
    {
        await In("elif");
        var asked = await Start("elif", type: Short);
        await new DecideClockBreakHandler(_db, As("mudur")).Handle(new(asked.BreakId, true, Deduct: true), default);
        var rest = (await Breaks()).Single();
        Assert.Equal(BreakDeduction.All, rest.Deduction);
        await End("elif");
        await new DecideClockBreakHandler(_db, As("mudur")).Handle(new(rest.Id, true, Deduct: false), default);
        Assert.Equal(BreakDeduction.None, rest.Deduction);
        Assert.Equal(BreakDeduction.None, (await _db.BreakTypes.SingleAsync(t => t.Id == rest.BreakTypeId)).Deduction);

        var second = await Start("elif"); // yemek: türdeki gibi kalır
        await Decide(second.BreakId, true);
        Assert.Equal(BreakDeduction.All, (await Breaks()).Last().Deduction);
    }

    [Fact]
    public async Task Cikis_Onayindaki_Deduct_Cikisla_Kapanan_Molaya_Uygulanir()
    {
        await Buttons();
        await In("elif", ClockMethod.Manual);
        await Start("elif", ClockMethod.QR, type: Short);
        await End("elif", ClockMethod.QR);
        await Start("elif", ClockMethod.QR, type: Short);
        await Out("elif", ClockMethod.Manual);
        await new DecideClockRequestHandler(_db, As("mudur")).Handle(new((await Last()).Id, true, Deduct: true), default);
        Assert.Equal([BreakDeduction.None, BreakDeduction.All], (await Breaks()).Select(b => b.Deduction));
    }

    // ── Hatırlatma ──
    [Fact]
    public async Task Hatirlatma_Turun_Suresi_Dolunca_Gider()
    {
        var now = BusinessTime.Now();
        var t = await Record("elif", now.AddHours(-3), null);
        var rest = await Break(t, now.AddMinutes(-14), null, planned: 15);
        rest.TypeName = "Kısa mola";
        await _db.SaveChangesAsync();
        await ReminderSweep.RunAsync(_db, now, default);
        Assert.Empty(await Sent(NotificationType.BreakLong));
        await ReminderSweep.RunAsync(_db, now.AddMinutes(1), default);
        await ReminderSweep.RunAsync(_db, now.AddMinutes(2), default);
        Assert.Equal("Kısa mola süren doldu. Döndüysen kaydet.", Assert.Single(await Sent(NotificationType.BreakLong)).Message);
    }

    [Fact]
    public async Task Uzun_Mola_Bir_Kez_Hatirlatilir()
    {
        var now = BusinessTime.Now();
        var t = await Record("elif", now.AddHours(-3), null);
        await Break(t, now.AddMinutes(-59), null); // planlanan 60 dk
        await ReminderSweep.RunAsync(_db, now, default);
        Assert.Empty(await Sent(NotificationType.BreakLong));
        await ReminderSweep.RunAsync(_db, now.AddMinutes(2), default);
        await ReminderSweep.RunAsync(_db, now.AddMinutes(30), default);
        var n = Assert.Single(await Sent(NotificationType.BreakLong));
        Assert.Equal((_id["elif"], t.Id, _branch.Id), (n.UserId, n.RelatedEntityId!.Value, n.BranchId!.Value));
    }

    [Fact]
    public async Task Sure_Bir_Dakika_Asilinca_Yoneticiye_Bir_Kez_Haber_Gider()
    {
        var now = BusinessTime.Now();
        var t = await Record("elif", now.AddHours(-3), null);
        var rest = await Break(t, now.AddMinutes(-15), null, planned: 15);   // süre tam şimdi doldu
        rest.TypeName = "Kısa mola";
        await _db.SaveChangesAsync();

        await ReminderSweep.RunAsync(_db, now, default);
        Assert.Empty(await Sent(NotificationType.BreakOverdue));
        await ReminderSweep.RunAsync(_db, now.AddMinutes(1), default);
        await ReminderSweep.RunAsync(_db, now.AddMinutes(5), default);

        var told = await Sent(NotificationType.BreakOverdue);
        var n = Assert.Single(told, x => x.UserId == _id["mudur"]);
        Assert.Equal($"elif henüz moladan dönmedi. Kısa mola süresi {now:HH:mm} itibarıyla doldu.", n.Message);
        Assert.Equal((t.Id, _branch.Id), (n.RelatedEntityId!.Value, n.BranchId!.Value));
        Assert.DoesNotContain(told, x => x.UserId == _id["elif"]);
    }

    [Fact]
    public async Task Moladan_Donen_Icin_Yoneticiye_Haber_Gitmez()
    {
        var now = BusinessTime.Now();
        var t = await Record("elif", now.AddHours(-3), null);
        await Break(t, now.AddMinutes(-20), now.AddMinutes(-2), planned: 15);
        await ReminderSweep.RunAsync(_db, now, default);
        Assert.Empty(await Sent(NotificationType.BreakOverdue));
    }
}
