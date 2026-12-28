using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Authorization;
using Shift.Application.Common.Exceptions;
using Shift.Application.Common.Services;
using Shift.Application.Features.Pulse;
using Shift.Domain.Entities;
using Shift.Infrastructure.Background;
using Shift.Infrastructure.Persistence;
using ShiftEntity = Shift.Domain.Entities.Shift;

namespace Shift.Tests;

// Vardiya nabzı ve takdir: ne zaman sorulur, kim görür, düşük gün neye bağlanır, kime teşekkür edilir.
public class ShiftPulseTests
{
    private readonly Guid _t = Guid.NewGuid();
    private readonly DateTime _now = BusinessTime.Now();
    private DateOnly Today => DateOnly.FromDateTime(_now);
    private ShiftDbContext _db = null!;
    private Guid _branch, _other, _ayse, _can, _guest, _manager, _manager2, _owner, _position;

    private async Task SetupAsync()
    {
        _db = new ShiftDbContext(
            new DbContextOptionsBuilder<ShiftDbContext>().UseInMemoryDatabase(Guid.NewGuid().ToString()).Options,
            new FakeTenantProvider { CurrentTenantId = _t });
        var (a, b) = (new Branch { TenantId = _t, Name = "Kadıköy" }, new Branch { TenantId = _t, Name = "Moda" });
        var pos = new Position { TenantId = _t, Name = "Bar" };
        var roles = Enum.GetValues<RoleType>().ToDictionary(r => r, r => new Role { Type = r, Name = r.ToString() });
        _db.AddRange(a, b, pos, new Tenant { Id = _t, Name = "K", PaidUntil = DateTime.UtcNow.AddYears(1) });
        _db.AddRange(roles.Values);
        Guid Person(string n, RoleType r, Guid? branch)
        {
            var u = new User { TenantId = _t, FullName = n, Email = n + "@x.com", PasswordHash = "x", IsActive = true };
            _db.AddRange(u, new UserRole { TenantId = _t, UserId = u.Id, RoleId = roles[r].Id });
            if (branch is { } id) _db.Add(new UserBranch { TenantId = _t, UserId = u.Id, BranchId = id });
            return u.Id;
        }
        (_branch, _other, _position) = (a.Id, b.Id, pos.Id);
        _ayse = Person("Ayşe", RoleType.Staff, a.Id);
        _can = Person("Can", RoleType.AssistantManager, a.Id);
        _guest = Person("Gizem", RoleType.Staff, b.Id);
        _manager = Person("Müdür", RoleType.Manager, a.Id);
        _manager2 = Person("Nazlı", RoleType.Manager, a.Id);
        _owner = Person("Sahip", RoleType.Owner, null);
        await _db.SaveChangesAsync();
    }

    private FakeCurrentUserProvider As(Guid u) => new() { CurrentUserId = u };
    private async Task<Guid> Worked(Guid who, DateTime start, double hours = 8, Guid? shift = null, Guid? branch = null)
    {
        var c = new TimeClock { TenantId = _t, UserId = who, BranchId = branch ?? _branch, CheckInTime = start, CheckOutTime = start.AddHours(hours), ShiftId = shift, Method = ClockMethod.QR };
        _db.Add(c);
        await _db.SaveChangesAsync();
        return c.Id;
    }
    private Task<Guid> JustWorked(Guid who, double hours = 8) => Worked(who, _now.AddHours(-hours).AddMinutes(-5), hours);
    private Task<MyPulseDto?> Mine(Guid who) => new MyPulseHandlers(_db, As(who)).Handle(new MyPulseQuery(), default);
    private Task Save(Guid who, Guid clock, int score, string? comment = null, bool ownerOnly = false)
        => new MyPulseHandlers(_db, As(who)).Handle(new SavePulseCommand(clock, score, comment, ownerOnly), default);
    private async Task Pulse(Guid who, DateOnly day, int score, bool ownerOnly = false)
    {
        var clock = await Worked(who, day.ToDateTime(new TimeOnly(9, 0), DateTimeKind.Utc));
        _db.Add(new ShiftPulse { TenantId = _t, BranchId = _branch, UserId = who, TimeClockId = clock, WorkDate = day, Score = score, OwnerOnly = ownerOnly });
        await _db.SaveChangesAsync();
    }
    private Task<PulseWeekDto> Week(Guid who, DateOnly? day = null) => new PulseWeekHandler(_db, As(who)).Handle(new PulseWeekQuery(_branch, day ?? Today), default);
    private Task Thank(Guid from, Guid to, string text = "Eline sağlık") => new ThanksHandlers(_db, As(from)).Handle(new SayThanksCommand(_branch, to, Today, text), default);

    [Fact]
    public async Task Cikistan_Sonra_Sorulur_Kimin_Gorecegi_Adiyla_Yazar()
    {
        await SetupAsync();
        Assert.Null(await Mine(_ayse));
        var clock = await JustWorked(_ayse);
        var q = (await Mine(_ayse))!;
        Assert.Equal((clock, "Kadıköy", (int?)null), (q.TimeClockId, q.BranchName, q.Score));
        Assert.Equal(["Müdür", "Nazlı"], q.Managers);
        Assert.Equal(["Sahip"], q.Owners);

        // Yöneticinin cevabını yalnız sahip görür; sahibe hiç sorulmaz.
        await JustWorked(_manager);
        Assert.Empty((await Mine(_manager))!.Managers);
        await JustWorked(_owner);
        Assert.Null(await Mine(_owner));
    }

    [Theory]
    [InlineData(-8, 8, true)]
    [InlineData(-0.5, 0.4, false)]    // yanlışlıkla giriş-çıkış
    [InlineData(-40, 39, false)]      // unutulmuş çıkış
    [InlineData(-34, 8, false)]       // bir günden eski
    public async Task Yalniz_Yeni_Biten_Gercek_Vardiya_Sorulur(double startedAgo, double hours, bool asked)
    {
        await SetupAsync();
        await Worked(_ayse, _now.AddHours(startedAgo).AddMinutes(-1), hours);
        Assert.Equal(asked, await Mine(_ayse) is not null);
    }

    [Fact]
    public async Task Cevap_Degisir_Silinir_Kapaliyken_Alinmaz()
    {
        await SetupAsync();
        var clock = await JustWorked(_ayse);
        await Save(_ayse, clock, 2, "  Yetişemedik ", ownerOnly: true);
        await Save(_ayse, clock, 4, " ");
        var row = await _db.ShiftPulses.SingleAsync();
        Assert.Equal((4, null, false), (row.Score, row.Comment, row.OwnerOnly));
        Assert.Equal(4, (await Mine(_ayse))!.Score);

        await Assert.ThrowsAsync<InvalidOperationException>(() => Save(_can, clock, 1));   // başkasının vardiyası
        await new MyPulseHandlers(_db, As(_can)).Handle(new DeletePulseCommand(clock), default);
        Assert.Equal(1, await _db.ShiftPulses.CountAsync());
        await new MyPulseHandlers(_db, As(_ayse)).Handle(new DeletePulseCommand(clock), default);
        Assert.Equal(0, await _db.ShiftPulses.CountAsync());

        await new PulseSettingsHandlers(_db).Handle(new UpdatePulseSettingsCommand(false, true), default);
        Assert.Null(await Mine(_ayse));
        await Assert.ThrowsAsync<InvalidOperationException>(() => Save(_ayse, clock, 1));
    }

    [Fact]
    public async Task Gece_Kapanisi_Vardiyanin_Basladigi_Gune_Yazilir()
    {
        await SetupAsync();
        var start = _now.AddHours(-9);
        var planned = start.Date.AddDays(-1).AddHours(23).AddMinutes(55);
        var shift = new ShiftEntity { TenantId = _t, BranchId = _branch, PositionId = _position, UserId = _ayse, StartTime = DateTime.SpecifyKind(planned, DateTimeKind.Utc), EndTime = planned.AddHours(8), Status = ShiftStatus.Published };
        _db.Add(shift);
        var clock = await Worked(_ayse, start, 8, shift.Id);
        await Save(_ayse, clock, 3);
        Assert.Equal(DateOnly.FromDateTime(planned), (await _db.ShiftPulses.SingleAsync()).WorkDate);
    }

    [Fact]
    public async Task Yonetici_Sahibe_Yazilani_Ve_Diger_Yoneticiyi_Gormez()
    {
        await SetupAsync();
        await Pulse(_ayse, Today, 5);
        await Pulse(_can, Today, 1, ownerOnly: true);
        await Pulse(_manager2, Today, 1);
        await Pulse(_manager, Today, 1);

        var m = await Week(_manager);
        Assert.Equal(["Ayşe"], m.Answers.Select(a => a.Name));
        Assert.Equal(5, m.Average);
        Assert.Equal(1, m.Days.Single().Count);
        Assert.Equal(2, m.ShiftCount);   // Ayşe + Can: cevabın gizli olduğu belli olmaz, yalnız yanıt sayısı düşük
        Assert.Equal(["Ayşe", "Can"], m.Team.Select(t => t.Name));

        var o = await Week(_owner);
        Assert.Equal(4, o.Answers.Count);
        Assert.Equal(2, o.Average);
        Assert.Equal(4, o.Team.Count);
    }

    [Fact]
    public async Task Dusuk_Gunun_Yaninda_Plan_Durur()
    {
        await SetupAsync();
        var day = Today.AddDays(-7);
        var nine = day.ToDateTime(new TimeOnly(9, 0), DateTimeKind.Utc);
        ShiftEntity S(Guid? who) => new() { TenantId = _t, BranchId = _branch, PositionId = _position, UserId = who, StartTime = nine, EndTime = nine.AddHours(8), Status = ShiftStatus.Published };
        _db.AddRange(S(_ayse), S(_can), S(null));
        await _db.SaveChangesAsync();
        await Pulse(_ayse, day, 2);

        var d = (await Week(_owner, day)).Days.Single();
        Assert.Equal((3, 1, 0), (d.Reason!.ShiftCount, d.Reason.OpenShiftCount, d.Reason.LateCount));
        Assert.Equal(["Can"], d.Reason.Missing);

        await Pulse(_can, day, 5);
        Assert.Null((await Week(_owner, day)).Days.Single().Reason);   // ortalama 3,5
    }

    [Fact]
    public async Task Hafta_Pazartesiden_Baslar_Onceki_Haftayla_Karsilastirir()
    {
        await SetupAsync();
        var monday = new DateOnly(2026, 11, 2);
        await Pulse(_ayse, monday.AddDays(-1), 2);
        await Pulse(_ayse, monday, 4);
        await Pulse(_ayse, monday.AddDays(6), 5);
        await Pulse(_ayse, monday.AddDays(7), 1);
        var w = await Week(_manager, monday.AddDays(6));
        Assert.Equal((monday, 4.5, 2d, 2), (w.WeekStart, w.Average, w.PreviousAverage, w.ShiftCount));
        Assert.Equal([monday.AddDays(6), monday], w.Answers.Select(a => a.WorkDate));
        var ayse = w.Team.Single(t => t.Name == "Ayşe");
        Assert.Equal((2, monday.AddDays(6)), (ayse.ShiftCount, ayse.LastWorkDate));
    }

    [Theory]
    [InlineData(new[] { 5, 2, 2, 2 }, true)]
    [InlineData(new[] { 1, 1, 1, 4 }, false)]   // düzelmiş
    [InlineData(new[] { 4, 1, 2, 1 }, true)]
    [InlineData(new[] { 3, 2, 2 }, false)]
    [InlineData(new[] { 1, 1 }, false)]         // iki cevapla hüküm verilmez
    public async Task Ust_Uste_Zor_Gecen_Kisi_One_Cikar(int[] scores, bool watched)
    {
        await SetupAsync();
        for (var i = 0; i < scores.Length; i++) await Pulse(_ayse, Today.AddDays(i - scores.Length + 1), scores[i]);
        var watch = (await Week(_manager)).Watch;
        if (!watched) { Assert.Empty(watch); return; }
        Assert.Equal(scores[^3..], Assert.Single(watch).Scores);
    }

    [Fact]
    public async Task Tesekkur_Kisiye_Haber_Olur_Cift_Dokunus_Tekrarlamaz()
    {
        await SetupAsync();
        await Thank(_manager, _ayse, " Eline sağlık ");
        await Thank(_manager, _ayse, "Eline sağlık");
        await Thank(_owner, _ayse, "Eline sağlık");
        var n = await _db.Notifications.Where(x => x.UserId == _ayse && x.Type == NotificationType.ThanksReceived).Select(x => x.Message).ToListAsync();
        Assert.Equal(["Müdür: Eline sağlık", "Sahip: Eline sağlık"], n.Order());
        Assert.Equal(2, (await new ThanksHandlers(_db, As(_ayse)).Handle(new MyThanksQuery(), default)).Count);
        Assert.Empty(await new ThanksHandlers(_db, As(_can)).Handle(new MyThanksQuery(), default));

        var w = await Week(_manager);
        Assert.Equal(2, w.Thanks.Count);
        Assert.NotNull(w.Team.Single(t => t.Name == "Ayşe").LastThankedAt);
        Assert.Null(w.Team.Single(t => t.Name == "Can").LastThankedAt);

        await Assert.ThrowsAsync<InvalidOperationException>(() => Thank(_owner, _owner));
        (await _db.Users.FindAsync(_can))!.IsActive = false;
        await _db.SaveChangesAsync();
        await Assert.ThrowsAsync<InvalidOperationException>(() => Thank(_manager, _can));
    }

    [Theory]
    [InlineData("ab", 0, false)]
    [InlineData("abc", 0, true)]
    [InlineData(null, 0, false)]
    [InlineData("Eline sağlık", 1, false)]
    [InlineData("Eline sağlık", -31, true)]
    [InlineData("Eline sağlık", -32, false)]
    public void Tesekkur_Ne_Zaman_Gecerli(string? text, int day, bool ok)
        => Assert.Equal(ok, new SayThanksValidator().Validate(new SayThanksCommand(_branch, _ayse, Today.AddDays(day), text!)).IsValid);

    [Fact]
    public void Puan_Bes_Yuzden_Biridir()
    {
        bool Ok(int s, string? c = null) => new SavePulseValidator().Validate(new SavePulseCommand(Guid.NewGuid(), s, c)).IsValid;
        Assert.True(Ok(1) && Ok(5));
        Assert.False(Ok(0) || Ok(6) || Ok(3, new string('a', 501)));
    }

    [Fact]
    public async Task Baska_Subeden_Gelene_Calistigi_Subeden_Tesekkur_Edilir()
    {
        await SetupAsync();
        Task Check(Guid by, Guid to) => new AccessPolicy(_db, As(by)).CheckAsync(new SayThanksCommand(_branch, to, Today, "Eline sağlık"), default);
        await Assert.ThrowsAsync<ForbiddenAccessException>(() => Check(_manager, _guest));
        await JustWorked(_guest);
        await Check(_manager, _guest);
        var workedOn = DateOnly.FromDateTime(_now.AddHours(-8).AddMinutes(-5));   // pazartesi gecesi önceki haftadır
        Assert.Contains((await Week(_manager, workedOn)).Team, t => t.Name == "Gizem");
        await Check(_owner, _manager);
        foreach (var to in new[] { _manager, _manager2, _owner })
            await Assert.ThrowsAsync<ForbiddenAccessException>(() => Check(_manager, to));
        await Assert.ThrowsAsync<ForbiddenAccessException>(() => Check(_can, _ayse));
    }

    // ── Cuma hatırlatması ──

    private static readonly DateTime Friday = new(2026, 6, 5, 16, 0, 0, DateTimeKind.Utc);

    private async Task<List<Guid>> Remind(DateTime at)
    {
        await ReminderSweep.RunAsync(_db, at, default);
        return await _db.Notifications.IgnoreQueryFilters().Where(n => n.Type == NotificationType.ThanksReminder).Select(n => n.UserId).ToListAsync();
    }

    [Fact]
    public async Task Kimseye_Tesekkur_Edilmeyen_Hafta_Cuma_Bir_Kez_Hatirlatilir()
    {
        await SetupAsync();
        await Worked(_ayse, Friday.AddDays(-4));
        await Worked(_can, Friday.AddDays(-3));
        await Worked(_manager, Friday.AddDays(-3));        // yöneticinin kendi vardiyası sayılmaz
        await Worked(_ayse, Friday.AddDays(-5));           // geçen hafta
        Assert.Empty(await Remind(Friday));
        await Worked(_ayse, Friday.AddDays(-2));
        Assert.Empty(await Remind(Friday.AddDays(-1)));
        Assert.Empty(await Remind(Friday.AddHours(-3)));
        Assert.Equal(new[] { _manager, _manager2 }.Order(), (await Remind(Friday)).Order());   // yöneticisi olan şubede sahip rahatsız edilmez
        Assert.Equal(2, (await Remind(Friday.AddMinutes(1))).Count);
        Assert.StartsWith("Kadıköy: ekip bu hafta 3 vardiya", (await _db.Notifications.FirstAsync(n => n.Type == NotificationType.ThanksReminder)).Message);
    }

    [Theory]
    [InlineData("thanked")]
    [InlineData("off")]
    [InlineData("expired")]
    [InlineData("noManager")]
    public async Task Hatirlatma_Gereksizse_Gitmez(string why)
    {
        await SetupAsync();
        foreach (var d in new[] { 4, 3, 2 }) await Worked(_ayse, Friday.AddDays(-d));
        if (why == "thanked") _db.Add(new ShiftThanks { TenantId = _t, BranchId = _branch, FromUserId = _owner, ToUserId = _ayse, WorkDate = new(2026, 6, 2), Message = "x", CreatedAt = Friday.AddDays(-2) });
        if (why == "off") _db.Add(new OvertimeSettings { TenantId = _t, ThanksReminder = false });
        if (why == "expired") { var tenant = (await _db.Tenants.FindAsync(_t))!; (tenant.PaidUntil, tenant.TrialEndsAt) = (null, DateTime.UtcNow.AddYears(-1)); }
        if (why == "noManager") _db.RemoveRange(_db.UserBranches.Where(b => b.UserId == _manager || b.UserId == _manager2));
        await _db.SaveChangesAsync();
        Assert.Equal(why == "noManager" ? [_owner] : [], await Remind(Friday));
    }
}
