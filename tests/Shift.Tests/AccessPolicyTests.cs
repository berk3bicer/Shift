using Shift.Application.Common.Interfaces;
using Shift.Application.Features.Overtime.Records.Export;
using Shift.Application.Common.Services.Overtime;
using Shift.Application.Features.ChecklistRuns.Correct;
using Shift.Application.Features.ChecklistRuns.Logbook;
using Shift.Application.Features.Checklists.Delete;
using Shift.Application.Features.Checklists.Update;
using Shift.Application.Features.ChecklistRuns.Mine;
using System.Runtime.CompilerServices;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Authorization;
using Shift.Application.Common.Exceptions;
using Shift.Application.Common.Services;
using Shift.Application.Features.Announcements.Create;
using Shift.Application.Features.Attachments.List;
using Shift.Application.Features.Branches.Create;
using Shift.Application.Features.Branches.List;
using Shift.Application.Features.Branches.Update;
using Shift.Application.Features.ChecklistRuns.Check;
using Shift.Application.Features.ChecklistRuns.Get;
using Shift.Application.Features.ChecklistRuns.List;
using Shift.Application.Features.ChecklistRuns.Start;
using Shift.Application.Features.Checklists.Create;
using Shift.Application.Features.Overtime.Approvals;
using Shift.Application.Features.Overtime.Mine;
using Shift.Application.Features.Overtime.Records.List;
using Shift.Application.Features.Overtime.Summary;
using Shift.Application.Features.OvertimeSettings.Get;
using Shift.Application.Features.Positions.List;
using Shift.Application.Features.Positions.Update;
using Shift.Application.Features.Pulse;
using Shift.Application.Features.ShiftNotes.Create;
using Shift.Application.Features.ShiftNotes.Delete;
using Shift.Application.Features.ShiftNotes.Read;
using Shift.Application.Features.ShiftNotes.Resolve;
using Shift.Application.Features.ShiftNotes.Subjects;
using Shift.Application.Features.ShiftNotes.Summary;
using Shift.Application.Features.ShiftNotes.List;
using Shift.Application.Features.ShiftPool.Decide;
using Shift.Application.Features.ShiftPool.Pending;
using Shift.Application.Features.ShiftPool.Take;
using Shift.Application.Features.ScheduleTemplates;
using Shift.Application.Features.Shifts.PublishWeek;
using Shift.Application.Features.Shifts.Delete;
using Shift.Application.Features.Shifts.Compliance;
using Shift.Application.Features.Shifts.Create;
using Shift.Application.Features.Shifts.List;
using Shift.Application.Features.Shifts.Update;
using Shift.Application.Features.ShiftTrades;
using Shift.Application.Features.ShiftCover;
using Shift.Application.Features.Staff.Create;
using Shift.Application.Features.Staff.Deactivate;
using Shift.Application.Features.Staff.Erase;
using Shift.Application.Features.Staff.List;
using Shift.Application.Features.Staff.SetRate;
using Shift.Application.Features.Staff.UpdateAccess;
using Shift.Application.Features.Subscription;
using Shift.Application.Features.Tasks.Create;
using Shift.Application.Features.Tasks.List;
using Shift.Application.Features.Training;
using Shift.Application.Features.Staff.Reactivate;
using Shift.Application.Features.Tasks.Move;
using Shift.Application.Features.TimeClocks.Add;
using Shift.Application.Features.TimeClocks.Approve;
using Shift.Application.Features.TimeClocks.ClockIn;
using Shift.Application.Features.TimeClocks.Decide;
using Shift.Application.Features.TimeClocks.History;
using Shift.Application.Features.TimeClocks.List;
using Shift.Application.Features.TimeClocks.Screens;
using Shift.Application.Features.TimeOff.Create;
using Shift.Application.Features.TimeOff.Decide;
using Shift.Application.Features.TimeOff.Pending;
using Shift.Domain.Entities;
using Shift.Infrastructure.Persistence;
using ShiftEntity = Shift.Domain.Entities.Shift;

namespace Shift.Tests;

// Spec 3: rol + şube kapsamı. İki şube (A, B); A'da iki yönetici, bir kıdemli, bir personel.
public class AccessPolicyTests
{
    private sealed class World
    {
        public required ShiftDbContext Db;
        public required Guid Tenant, A, B, Position;
        public readonly Dictionary<string, Guid> Id = new();
        public readonly FakeCurrentUserProvider Cu = new();

        public World As(string who) { Cu.CurrentUserId = Id[who]; return this; }
        public Task Check(object request) => new AccessPolicy(Db, Cu).CheckAsync(request, CancellationToken.None);
        public Task Denied(object request) => Assert.ThrowsAsync<ForbiddenAccessException>(() => Check(request));
        public async Task<T> Add<T>(T e) where T : class { Db.Add(e); await Db.SaveChangesAsync(); return e; }
    }

    private static async Task<World> SetupAsync()
    {
        var tenant = Guid.NewGuid();
        var db = new ShiftDbContext(
            new DbContextOptionsBuilder<ShiftDbContext>().UseInMemoryDatabase(Guid.NewGuid().ToString()).Options,
            new FakeTenantProvider { CurrentTenantId = tenant });
        var a = new Branch { TenantId = tenant, Name = "A" };
        var b = new Branch { TenantId = tenant, Name = "B" };
        var pos = new Position { TenantId = tenant, Name = "Barista", HourlyRate = 100 };
        db.AddRange(a, b, pos);
        var roles = Enum.GetValues<RoleType>().ToDictionary(t => t, t => new Role { Type = t, Name = t.ToString() });
        db.AddRange(roles.Values);
        var w = new World { Db = db, Tenant = tenant, A = a.Id, B = b.Id, Position = pos.Id };
        void Person(string name, RoleType role, Guid? branch)
        {
            var u = new User { TenantId = tenant, FullName = name, Email = name + "@x.com", PasswordHash = "x", IsActive = true, HourlyRateOverride = 150, EmailVerifiedAt = DateTime.UtcNow };
            db.Users.Add(u);
            db.UserRoles.Add(new UserRole { TenantId = tenant, UserId = u.Id, RoleId = roles[role].Id });
            if (branch is { } br) db.UserBranches.Add(new UserBranch { TenantId = tenant, UserId = u.Id, BranchId = br });
            w.Id[name] = u.Id;
        }
        Person("sahip", RoleType.Owner, null);
        Person("yonetici", RoleType.Manager, a.Id);
        Person("yonetici2", RoleType.Manager, a.Id);
        Person("kidemli", RoleType.AssistantManager, a.Id);
        Person("personel", RoleType.Staff, a.Id);
        Person("personel2", RoleType.Staff, a.Id);
        Person("yoneticiB", RoleType.Manager, b.Id);
        Person("personelB", RoleType.Staff, b.Id);
        await db.SaveChangesAsync();
        return w;
    }

    private static Task<TimeOffRequest> Leave(World w, string who) => w.Add(new TimeOffRequest
    {
        TenantId = w.Tenant, UserId = w.Id[who], StartDate = new(2027, 1, 4), EndDate = new(2027, 1, 5), Status = TimeOffStatus.Pending
    });

    private static Task<ShiftEntity> Shift(World w, Guid branch, string? who, DateTime? start = null) => w.Add(new ShiftEntity
    {
        TenantId = w.Tenant, BranchId = branch, PositionId = w.Position, UserId = who is null ? null : w.Id[who],
        StartTime = start ?? new DateTime(2027, 1, 4, 9, 0, 0, DateTimeKind.Utc),
        EndTime = (start ?? new DateTime(2027, 1, 4, 9, 0, 0, DateTimeKind.Utc)).AddHours(8), Status = ShiftStatus.Published
    });

    private static CreateShiftCommand NewShift(World w, Guid branch, string? who = null) => new(branch, w.Position,
        who is null ? null : w.Id[who], new(2027, 1, 4, 9, 0, 0, DateTimeKind.Utc), new(2027, 1, 4, 17, 0, 0, DateTimeKind.Utc), null);

    // ── Emniyet ağı: her isteğin kuralı var ──

    [Fact]
    public async Task Her_Istegin_Yetki_Kurali_Var()
    {
        var w = (await SetupAsync()).As("sahip");
        var requests = typeof(AccessPolicy).Assembly.GetTypes()
            .Where(t => !t.IsAbstract && typeof(IBaseRequest).IsAssignableFrom(t)).ToList();
        Assert.True(requests.Count > 70);
        var missing = new List<string>();
        foreach (var t in requests)
        {
            try { await w.Check(RuntimeHelpers.GetUninitializedObject(t)); }
            catch (ForbiddenAccessException) { missing.Add(t.Name); }
        }
        Assert.Empty(missing);
    }

    [Fact]
    public async Task Kart_Kodunu_Yalniz_Sahip_Kullanir()
    {
        var w = await SetupAsync();
        await w.As("sahip").Check(new RedeemCodeCommand("x"));
        foreach (var who in new[] { "yonetici", "kidemli", "personel" })
            await w.As(who).Denied(new RedeemCodeCommand("x"));
    }

    [Fact]
    public async Task Havuz_Durumunu_Personel_De_Okur_Ayari_Okuyamaz()
    {
        var w = (await SetupAsync()).As("personel");
        await w.Check(new Shift.Application.Features.ShiftPool.State.ShiftPoolStateQuery());
        await w.Denied(new Shift.Application.Features.ShiftPoolSettings.Get.GetShiftPoolSettingsQuery());
    }

    private sealed record UnknownRequest : IRequest;

    [Fact]
    public async Task Tabloda_Olmayan_Istek_Sahibe_Bile_Kapali()
        => await (await SetupAsync()).As("sahip").Denied(new UnknownRequest());

    [Fact]
    public async Task Pasiflestirilen_Kisinin_Eski_Tokeni_Ise_Yaramaz()
    {
        var w = await SetupAsync();
        (await w.Db.Users.FirstAsync(u => u.FullName == "yonetici")).IsActive = false;
        await w.Db.SaveChangesAsync();
        await Assert.ThrowsAsync<UnauthorizedAccessException>(() => w.As("yonetici").Check(new ListStaffQuery()));
    }

    [Fact]
    public async Task Epostasi_Dogrulanmamis_Sahip_Davet_Gonderemez()
    {
        var w = (await SetupAsync()).As("sahip");
        var invite = new CreateStaffCommand("Yeni", "yeni@x.com", RoleType.Staff, [w.A], null);
        await w.Check(invite);
        (await w.Db.Users.FirstAsync(u => u.FullName == "sahip")).EmailVerifiedAt = null;
        await w.Db.SaveChangesAsync();
        await w.Denied(invite);
        await w.Check(new ListStaffQuery()); // geri kalan her şey açık
    }

    // ── Onay hiyerarşisi ──

    [Theory]
    [InlineData("yonetici", "personel", true)]
    [InlineData("yonetici", "kidemli", true)]
    [InlineData("yonetici", "yonetici", false)]   // kendisi
    [InlineData("yonetici", "yonetici2", false)]  // eşit seviye
    [InlineData("yonetici", "sahip", false)]
    [InlineData("yonetici", "personelB", false)]  // başka şube
    [InlineData("kidemli", "personel", false)]
    [InlineData("personel", "personel2", false)]
    [InlineData("sahip", "yonetici", true)]
    [InlineData("sahip", "personelB", true)]
    public async Task Izin_Karari_Hiyerarsiye_Uyar(string decider, string requester, bool allowed)
    {
        var w = await SetupAsync();
        var leave = (await Leave(w, requester)).Id;
        var decide = new DecideTimeOffCommand(leave, TimeOffDecision.Approve, null);
        var cancel = new Shift.Application.Features.TimeOff.Cancel.CancelTimeOffCommand(leave); // iptal de aynı kurala bağlı
        w.As(decider);
        if (allowed) { await w.Check(decide); await w.Check(cancel); }
        else { await w.Denied(decide); await w.Denied(cancel); }
    }

    [Fact]
    public async Task Bekleyen_Izinler_Yalniz_Karar_Verebileceklerini_Gosterir()
    {
        var w = await SetupAsync();
        foreach (var who in new[] { "yonetici", "yonetici2", "kidemli", "personel", "personelB" }) await Leave(w, who);
        async Task<string[]> Names(string who) => (await new PendingTimeOffHandler(w.Db, w.As(who).Cu)
            .Handle(new(), default)).Select(r => r.UserFullName).Order().ToArray();
        Assert.Equal(["kidemli", "personel"], await Names("yonetici"));
        Assert.Equal(["personelB"], await Names("yoneticiB"));
        Assert.Equal(5, (await Names("sahip")).Length);
    }

    [Fact]
    public async Task Onayli_Izinler_Gun_Araligina_Ve_Kapsama_Gore_Gelir()
    {
        var w = await SetupAsync();
        foreach (var who in new[] { "yonetici2", "personel", "personelB" }) await Leave(w, who);
        var leaves = await w.Db.TimeOffRequests.ToListAsync();
        async Task<string[]> Names(string who, int shift = 0) => (await new Shift.Application.Features.TimeOff.Approved.ApprovedTimeOffHandler(w.Db, w.As(who).Cu)
            .Handle(new(leaves[0].EndDate.AddDays(shift), leaves[0].EndDate.AddDays(shift + 6)), default)).Select(r => r.UserFullName).Order().ToArray();
        Assert.Empty(await Names("sahip")); // bekleyen talep izin sayılmaz
        leaves.ForEach(l => l.Status = TimeOffStatus.Approved);
        await w.Db.SaveChangesAsync();
        Assert.Equal(3, (await Names("sahip")).Length);
        Assert.Equal(["personel"], await Names("yonetici"));
        Assert.Empty(await Names("sahip", 1)); // aralıktan önce biten
    }

    [Theory]
    [InlineData("personel", new[] { "yonetici", "yonetici2" })]
    [InlineData("kidemli", new[] { "yonetici", "yonetici2" })]
    [InlineData("yonetici", new[] { "sahip" })]
    public async Task Izin_Bildirimi_Karar_Verebilenlere_Gider(string requester, string[] expected)
    {
        var w = (await SetupAsync()).As(requester);
        await new CreateTimeOffHandler(w.Db, w.Cu).Handle(
            new CreateTimeOffCommand(new(2027, 1, 4), new(2027, 1, 5), default, null), default);
        var got = await w.Db.Notifications.Join(w.Db.Users, n => n.UserId, u => u.Id, (n, u) => u.FullName).OrderBy(n => n).ToArrayAsync();
        Assert.Equal(expected.Order(), got);
    }

    [Fact]
    public async Task Yonetici_Kendi_Ve_Baska_Subenin_Havuz_Talebini_Onaylayamaz()
    {
        var w = await SetupAsync();
        async Task<Guid> Swap(Guid branch, string who) => (await w.Add(new ShiftSwap
        {
            TenantId = w.Tenant, ShiftId = (await Shift(w, branch, who)).Id, RequestedByUserId = w.Id[who],
            Type = SwapType.Give, Status = SwapStatus.Pending
        })).Id;
        var own = await Swap(w.A, "yonetici");
        var staff = await Swap(w.A, "personel");
        var other = await Swap(w.B, "personelB");
        w.As("yonetici");
        await w.Denied(new DecideShiftSwapCommand(own, SwapDecision.Approve));
        await w.Denied(new DecideShiftSwapCommand(other, SwapDecision.Approve));
        await w.Check(new DecideShiftSwapCommand(staff, SwapDecision.Approve));
        var pending = await new PendingShiftSwapsHandler(w.Db, w.Cu).Handle(new(), default);
        Assert.Equal(staff, Assert.Single(pending).SwapId);
    }

    [Fact]
    public async Task Yonetici_Iceren_Takasi_Yalniz_Sahip_Onaylar()
    {
        var w = await SetupAsync();
        async Task<Guid> Trade(string x, string y) => (await w.Add(new ShiftTrade
        {
            TenantId = w.Tenant, BranchId = w.A, RequesterUserId = w.Id[x], TargetUserId = w.Id[y], Scope = TradeScope.Week,
            WeekStart = new(2027, 1, 4), Status = TradeStatus.AwaitingManager
        })).Id;
        var peer = new DecideShiftTradeCommand(await Trade("personel", "yonetici2"), true);
        var staff = new DecideShiftTradeCommand(await Trade("personel", "personel2"), true);
        await w.As("yonetici").Denied(peer);
        await w.Check(staff);
        Assert.Equal(staff.TradeId, Assert.Single(await new ShiftTradeQueryHandlers(w.Db, w.Cu).Handle(new PendingShiftTradesQuery(), default)).Id);
        await w.As("sahip").Check(peer);
    }

    [Fact]
    public async Task Puantaj_Ve_Mesai_Onayi_Esit_Seviyeye_Kapali()
    {
        var w = await SetupAsync();
        async Task<ApproveTimeClockCommand> Clock(string who, Guid branch) => new((await w.Add(new TimeClock
        {
            TenantId = w.Tenant, UserId = w.Id[who], BranchId = branch, CheckInTime = new(2026, 12, 1, 9, 0, 0, DateTimeKind.Utc), Method = ClockMethod.Manual
        })).Id, true, true);
        w.As("yonetici");
        await w.Check(await Clock("personel", w.A));
        await w.Denied(await Clock("yonetici2", w.A));
        await w.Denied(await Clock("personelB", w.B));
        await w.Denied(new SetOvertimeApprovalCommand(w.Id["yonetici2"], new(2026, 11, 30), true));
        var seen = await Clock("personel", w.A);
        await w.As("kidemli").Denied(await Clock("personel", w.A));
        await w.Denied(new ClockHistoryQuery(seen.TimeClockId));
    }

    [Fact]
    public async Task Kodsuz_Giris_Karari_Elle_Kayit_Ve_Sube_Ekrani_Yetkisi()
    {
        var w = await SetupAsync();
        async Task<DecideClockRequestCommand> Request(string who, Guid branch) => new((await w.Add(new TimeClock
        {
            TenantId = w.Tenant, UserId = w.Id[who], BranchId = branch, CheckInTime = new(2026, 12, 1, 9, 0, 0, DateTimeKind.Utc), Method = ClockMethod.Request, CheckInPending = true
        })).Id, true);
        AddTimeClockCommand Add(string who, Guid branch) => new(w.Id[who], branch, new(2026, 12, 2, 9, 0, 0, DateTimeKind.Utc), new(2026, 12, 2, 17, 0, 0, DateTimeKind.Utc), "Telefonu yoktu");
        var own = await Request("yonetici", w.A);
        var staff = await Request("personel", w.A);
        var screenB = (await w.Add(new ClockScreen { TenantId = w.Tenant, BranchId = w.B, Name = "B", TokenHash = "x" })).Id;

        w.As("yonetici");
        await w.Check(staff);
        await w.Denied(own);                                // kendi isteğine karar veremez
        await w.Check(new ClockHistoryQuery(own.TimeClockId));   // ama kendi kaydının geçmişini görür
        await w.Check(new ClockHistoryQuery(staff.TimeClockId));
        var far = await Request("personelB", w.B);
        (await w.Db.TimeClocks.SingleAsync(t => t.Id == far.TimeClockId)).RejectedAt = DateTime.UtcNow; // süzgeç yetkiyi atlatmaz
        await w.Db.SaveChangesAsync();
        await w.Denied(new ClockHistoryQuery(far.TimeClockId));
        await w.Denied(await Request("yonetici2", w.A));
        await w.Denied(await Request("personelB", w.B));
        await w.Check(Add("personel", w.A));
        await w.Denied(Add("yonetici", w.A));               // kendine kayıt ekleyemez
        await w.Denied(Add("personel", w.B));
        await w.Denied(Add("personelB", w.A));              // o şubede çalışmıyor
        await w.Check(new CreateClockScreenCommand(w.A, "Tablet"));
        await w.Check(new ListClockScreensQuery(w.A));
        await w.Denied(new CreateClockScreenCommand(w.B, "Tablet"));
        await w.Denied(new ListClockScreensQuery(w.B));
        await w.Denied(new RemoveClockScreenCommand(screenB));

        foreach (var who in new[] { "kidemli", "personel" })
        {
            w.As(who);
            await w.Denied(staff);
            await w.Denied(Add("personel2", w.A));
            await w.Denied(new CreateClockScreenCommand(w.A, "Tablet"));
            await w.Denied(new ListClockScreensQuery(w.A));
        }

        w.As("sahip");
        await w.Check(own);
        await w.Check(Add("sahip", w.B));
        await w.Check(new RemoveClockScreenCommand(screenB));
        w.Cu.CurrentUserId = null;                          // cihaz: oturumsuz tek istek
        await w.Check(new ClockScreenCodeQuery("x"));
    }

    // ── Şube kapsamı ──

    [Fact]
    public async Task Yonetici_Yalniz_Kendi_Subesinde_Calisir()
    {
        var w = await SetupAsync();
        var inB = await Shift(w, w.B, "personelB");
        w.As("yonetici");
        await w.Check(NewShift(w, w.A, "personel"));
        await w.Denied(NewShift(w, w.B));
        await w.Denied(NewShift(w, w.A, "personelB")); // başka şubenin personeli
        await w.Denied(new UpdateShiftCommand(inB.Id, w.Position, null, inB.StartTime, inB.EndTime, null));
        await w.Denied(new ListShiftsQuery(w.B, inB.StartTime, inB.EndTime));
        await w.Denied(new ListTimeClocksQuery(false, w.B, null, null));
        await w.Denied(new ListTimeClocksQuery(false, null, null, null)); // şubesiz = tüm işletme
        await w.Denied(new GetOvertimeSummaryQuery(w.Id["personelB"], new(2026, 12, 1), new(2026, 12, 31)));
        await w.Denied(new CreateAnnouncementCommand("t", "b", null, null));
        await w.As("sahip").Check(NewShift(w, w.B, "personel"));
    }

    [Fact]
    public async Task Listeler_Subeye_Gore_Suzulur()
    {
        var w = await SetupAsync();
        foreach (var who in new[] { "personel", "personelB" })
            await w.Add(new OvertimeRecord { TenantId = w.Tenant, UserId = w.Id[who], PeriodStart = new(2026, 11, 1), PeriodEnd = new(2026, 11, 30) });
        w.As("yonetici");
        var staff = await new ListStaffHandler(w.Db, w.Cu).Handle(new(), default);
        Assert.Equal(["kidemli", "personel", "personel2", "yonetici", "yonetici2"], staff.Select(s => s.FullName));
        Assert.Equal("A", Assert.Single(await new ListBranchesHandler(w.Db, w.Cu).Handle(new(), default)).Name);
        Assert.Equal(w.Id["personel"], Assert.Single(await new ListOvertimeRecordsHandler(w.Db, w.Cu).Handle(new(null, null, null), default)).UserId);
        w.As("sahip");
        Assert.Equal(8, (await new ListStaffHandler(w.Db, w.Cu).Handle(new(), default)).Count);
        Assert.Equal(2, (await new ListBranchesHandler(w.Db, w.Cu).Handle(new(), default)).Count);
    }

    // ── Ekip ──

    [Fact]
    public async Task Yonetici_Esitini_Yonetemez_Ve_Yonetici_Davet_Edemez()
    {
        var w = (await SetupAsync()).As("yonetici");
        CreateStaffCommand Invite(RoleType r, Guid b) => new("Yeni", "yeni@x.com", r, [b], null);
        await w.Check(Invite(RoleType.Staff, w.A));
        await w.Check(Invite(RoleType.AssistantManager, w.A));
        await w.Denied(Invite(RoleType.Manager, w.A));
        await w.Denied(Invite(RoleType.Staff, w.B));
        await w.Check(new DeactivateStaffCommand(w.Id["personel"]));
        foreach (var who in new[] { "yonetici2", "sahip", "personelB" })
            await w.Denied(new DeactivateStaffCommand(w.Id[who]));
        await w.Denied(new SetStaffRateCommand(w.Id["personel"], 1));
        await w.Denied(new EraseStaffCommand(w.Id["personel"]));
        await w.As("sahip").Check(Invite(RoleType.Manager, w.B));
    }

    [Fact]
    public async Task Rol_Ve_Sube_Degisikligi_Yalniz_Sahipte_Ve_Aninda_Gecerli()
    {
        var w = await SetupAsync();
        var promote = new UpdateStaffAccessCommand(w.Id["personel"], RoleType.Manager, [w.A, w.B]);
        await w.As("yonetici").Denied(promote);
        await w.As("sahip").Check(promote);
        await new UpdateStaffAccessHandler(w.Db).Handle(promote, default);
        w.As("personel");
        await w.Check(NewShift(w, w.B));
        await w.Check(new PendingTimeOffQuery());
        await Assert.ThrowsAsync<InvalidOperationException>(() => new UpdateStaffAccessHandler(w.Db)
            .Handle(new(w.Id["sahip"], RoleType.Staff, [w.A]), default));
        Assert.False(new UpdateStaffAccessValidator().Validate(new UpdateStaffAccessCommand(w.Id["personel"], RoleType.Owner, [])).IsValid);
    }

    // ── Şubeler arası çalışanlar: eğitmen ve bölge müdürü ──

    private static async Task<Guid> Trainer(World w, params Guid[] branches)
    {
        var u = await w.Add(new User { TenantId = w.Tenant, FullName = "egitmen", Email = "egitmen@x.com", PasswordHash = "x", IsActive = true, HourlyRateOverride = 300, EmailVerifiedAt = DateTime.UtcNow });
        await w.Add(new UserRole { TenantId = w.Tenant, UserId = u.Id, RoleId = (await w.Db.Roles.FirstAsync(r => r.Type == RoleType.Trainer)).Id });
        foreach (var b in branches) await w.Add(new UserBranch { TenantId = w.Tenant, UserId = u.Id, BranchId = b });
        return w.Id["egitmen"] = u.Id;
    }

    [Fact]
    public async Task Egitmen_Gittigi_Subelerde_Egitir_Ve_Bakar_Ama_Cizelge_Izin_Ve_Ucrete_Karismaz()
    {
        var w = await SetupAsync();
        await Trainer(w, w.A, w.B);
        var card = await w.Add(new TrainingCard { TenantId = w.Tenant, BranchId = w.B, Title = "Latte" });
        var shared = await w.Add(new TrainingCard { TenantId = w.Tenant, Title = "Hijyen" });
        var day = new DateTime(2027, 1, 4, 0, 0, 0, DateTimeKind.Utc);
        w.As("egitmen");
        foreach (var b in new[] { w.A, w.B })
        {
            await w.Check(new ListShiftsQuery(b, day, day.AddDays(1)));
            await w.Check(new TrainingBoardQuery(b));
            await w.Check(new ListTasksQuery(b, null, null));
            await w.Denied(NewShift(w, b));
            await w.Denied(new ListTimeClocksQuery(false, b, null, null));
        }
        await w.Check(new ApproveTrainingCommand(card.Id, w.Id["personelB"], true));
        await w.Check(new ApproveTrainingCommand(shared.Id, w.Id["kidemli"], true));
        await w.Denied(new ApproveTrainingCommand(shared.Id, w.Id["yonetici"], true));
        await w.Denied(new ApproveTrainingCommand(shared.Id, w.Id["egitmen"], true));
        await w.Check(new DeleteTrainingCardCommand(card.Id));
        await w.Check(new DeleteTrainingCardCommand(shared.Id)); // her şubeye bakıyor
        await w.Denied(new PendingTimeOffQuery());
        await w.Denied(new ListOvertimeRecordsQuery(null, null, null));
        await w.Denied(new GetOvertimeSummaryQuery(w.Id["personel"], new(2026, 12, 1), new(2026, 12, 31)));
        await w.Denied(new CreateStaffCommand("Yeni", "yeni@x.com", RoleType.Staff, [w.A], null));
        await w.Denied(new DeactivateStaffCommand(w.Id["personel"]));
        await w.Denied(new UpdatePositionCommand(w.Position, "X", null, 100, true));
        Assert.All(await new ListStaffHandler(w.Db, w.Cu).Handle(new(), default), s => Assert.Null(s.HourlyRateOverride));

        // Yalnız A'ya bağlı eğitmen B'yi ve ortak kartı elleyemez.
        w.Db.UserBranches.Remove(await w.Db.UserBranches.FirstAsync(b => b.UserId == w.Id["egitmen"] && b.BranchId == w.B));
        await w.Db.SaveChangesAsync();
        await w.Denied(new TrainingBoardQuery(w.B));
        await w.Denied(new DeleteTrainingCardCommand(shared.Id));
    }

    [Fact]
    public async Task Egitmen_Ve_Diger_Yonetici_Sube_Yoneticisine_Degil_Sahibe_Baglidir()
    {
        var w = await SetupAsync();
        var id = await Trainer(w, w.A);
        var leave = await Leave(w, "egitmen");
        await w.As("yonetici").Denied(new DecideTimeOffCommand(leave.Id, TimeOffDecision.Approve, null));
        await w.Denied(new DeactivateStaffCommand(id));
        await w.Denied(new CreateStaffCommand("Yeni", "yeni@x.com", RoleType.Trainer, [w.A], null));
        await w.Denied(new CreateStaffCommand("Yeni", "yeni@x.com", RoleType.Staff, [w.A], null, AllBranches: true));
        await w.Denied(new CreateStaffCommand("Yeni", "yeni@x.com", RoleType.Staff, [w.A, w.B], null));
        foreach (var who in new[] { "egitmen", "yonetici2" })
            await w.Denied(new GetOvertimeSummaryQuery(w.Id[who], new(2026, 12, 1), new(2026, 12, 31)));
        await w.Check(new GetOvertimeSummaryQuery(w.Id["yonetici"], new(2026, 12, 1), new(2026, 12, 31)));
        var rates = (await new ListStaffHandler(w.Db, w.Cu).Handle(new(), default)).ToDictionary(s => s.FullName, s => s.HourlyRateOverride);
        Assert.Null(rates["egitmen"]);
        Assert.Null(rates["yonetici2"]);
        Assert.Equal(150, rates["personel"]);
        await w.As("sahip").Check(new DecideTimeOffCommand(leave.Id, TimeOffDecision.Approve, null));
    }

    [Fact]
    public async Task Sube_Yoneticisi_Diger_Subeyi_Etkileyen_Ortak_Kaydi_Degistiremez()
    {
        var w = (await SetupAsync()).As("yonetici");
        var rename = new UpdatePositionCommand(w.Position, "Bar", null, 100, true);
        await w.Denied(rename);
        await w.Denied(new UpdateBranchCommand(w.A, "Yeni ad", null));
        await w.Add(new UserBranch { TenantId = w.Tenant, UserId = w.Id["personel"], BranchId = w.B });
        await w.Denied(new DeactivateStaffCommand(w.Id["personel"])); // B şubesinde de çalışıyor
        await w.Denied(new ReactivateStaffCommand(w.Id["personel"]));
        await w.Check(new DeactivateStaffCommand(w.Id["personel2"]));
        await w.Add(new UserBranch { TenantId = w.Tenant, UserId = w.Id["yonetici"], BranchId = w.B }); // artık her şubeye bakıyor
        await w.Check(rename);
        await w.Check(new DeactivateStaffCommand(w.Id["personel"]));
    }

    [Fact]
    public async Task Butun_Subeler_Yetkisi_Yeni_Subeyi_De_Kapsar_Kapatilinca_Yalniz_Secilenler_Kalir()
    {
        var w = await SetupAsync();
        var access = new UpdateStaffAccessHandler(w.Db);
        await access.Handle(new(w.Id["yonetici"], RoleType.Manager, [], AllBranches: true), default);
        var c = (await new CreateBranchHandler(w.Db).Handle(new CreateBranchCommand("C", null, null, null), default)).BranchId;
        await w.As("yonetici").Check(NewShift(w, c));
        await w.As("yonetici2").Denied(NewShift(w, c)); // tek şubeli yönetici yeni şubeyi görmez
        Assert.Equal("A", Assert.Single(await new ListBranchesHandler(w.Db, w.Cu).Handle(new(), default)).Name);
        await access.Handle(new(w.Id["yonetici"], RoleType.Manager, [w.A]), default);
        await w.As("yonetici").Denied(NewShift(w, c));
        await new CreateBranchHandler(w.Db).Handle(new CreateBranchCommand("D", null, null, null), default);
        Assert.Equal("A", Assert.Single(await new ListBranchesHandler(w.Db, w.Cu).Handle(new(), default)).Name);
    }

    private sealed class FixedCalculator : IOvertimeCalculator
    {
        public Task<StaffOvertimeSummary> CalculateForUserAsync(Guid userId, DateOnly from, DateOnly to, CancellationToken ct = default)
            => Task.FromResult(new StaffOvertimeSummary(userId, "x", 10, 10, 0, [], 150, 1.5m, 1, 2, 3, 1500));
    }

    [Fact]
    public async Task Ucreti_Kapatilan_Yonetici_Saatleri_Gorur_Ucret_Ve_Bordroyu_Goremez()
    {
        var w = await SetupAsync();
        var access = new UpdateStaffAccessHandler(w.Db);
        var summary = new GetOvertimeSummaryQuery(w.Id["personel"], new(2026, 12, 1), new(2026, 12, 31));
        Task<StaffOvertimeSummary> Read() => new GetOvertimeSummaryHandler(new FixedCalculator(), w.Db, w.Cu).Handle(summary, default);
        await access.Handle(new(w.Id["yonetici"], RoleType.Manager, [w.A, w.B], PayHidden: true), default);

        w.As("yonetici");
        await w.Denied(new ListOvertimeRecordsQuery(null, null, null));
        await w.Denied(new ExportOvertimeRecordsQuery(null, null, null));
        await w.Check(summary);
        var hidden = await Read();
        Assert.Equal((10m, null, null, null), (hidden.TotalHours, hidden.AppliedHourlyRate, hidden.GrossAmount, hidden.NightPremium));
        Assert.All(await new ListStaffHandler(w.Db, w.Cu).Handle(new(), default), s => Assert.Null(s.HourlyRateOverride));
        Assert.All(await new ListPositionsHandler(w.Db, w.Cu).Handle(new(), default), p => Assert.Null(p.HourlyRate));
        await w.Check(NewShift(w, w.A, "personel")); // geri kalan işi sürer
        await w.Check(new PendingTimeOffQuery());

        // Göremediği ücreti boş gönderip pozisyonun adını değiştirir; ücret silinmez, yazılamaz.
        var positions = new UpdatePositionHandler(w.Db);
        await positions.Handle(new(w.Position, "Bar", null, null, true, CanSetRate: false), default);
        Assert.Equal(100, (await w.Db.Positions.FirstAsync(p => p.Id == w.Position)).HourlyRate);
        await Assert.ThrowsAsync<ForbiddenAccessException>(() => positions.Handle(new(w.Position, "Bar", null, 120, true, CanSetRate: false), default));

        await w.As("yonetici2").Check(new ListOvertimeRecordsQuery(null, null, null)); // ayar kişiye özel
        w.As("sahip");
        Assert.Equal(1500, (await Read()).GrossAmount);
        Assert.Equal("yonetici", Assert.Single(await new ListStaffHandler(w.Db, w.Cu).Handle(new(), default), s => s.PayHidden).FullName);

        await access.Handle(new(w.Id["yonetici"], RoleType.Manager, [w.A], PayHidden: false), default);
        await w.As("yonetici").Check(new ListOvertimeRecordsQuery(null, null, null));
        await access.Handle(new(w.Id["yonetici"], RoleType.Staff, [w.A], PayHidden: true), default);
        Assert.False((await w.Db.Users.FirstAsync(u => u.FullName == "yonetici")).PayHidden); // rol değişince iz bırakmaz
    }

    [Fact]
    public async Task Sube_Adi_Degisir_Ayni_Ad_Reddedilir()
    {
        var w = await SetupAsync();
        var update = new UpdateBranchHandler(w.Db);
        await update.Handle(new(w.A, " Moda ", " "), default);
        var a = await w.Db.Branches.FirstAsync(b => b.Id == w.A);
        Assert.Equal(("Moda", null), (a.Name, a.Address));
        await Assert.ThrowsAsync<InvalidOperationException>(() => update.Handle(new(w.B, "Moda", null), default));
        await Assert.ThrowsAsync<KeyNotFoundException>(() => update.Handle(new(Guid.NewGuid(), "X", null), default));
    }

    // ── Kıdemli ──

    [Fact]
    public async Task Kidemli_Vardiya_Yonetir_Ama_Onay_Ve_Ucret_Goremez()
    {
        var w = (await SetupAsync()).As("kidemli");
        await w.Check(NewShift(w, w.A, "personel"));
        await w.Denied(NewShift(w, w.B));
        await w.Check(new GetOvertimeSettingsQuery());
        await w.Check(new ListTimeClocksQuery(false, w.A, null, null));
        await w.Denied(new PendingTimeOffQuery());
        await w.Denied(new Shift.Application.Features.TimeOff.Approved.ApprovedTimeOffQuery(new(2026, 1, 1), new(2026, 1, 7)));
        await w.Denied(new ListOvertimeRecordsQuery(null, null, null));
        await w.Denied(new CreateStaffCommand("Yeni", "yeni@x.com", RoleType.Staff, [w.A], null));
        Assert.All(await new ListStaffHandler(w.Db, w.Cu).Handle(new(), default), s => Assert.Null(s.HourlyRateOverride));
        Assert.All(await new ListPositionsHandler(w.Db, w.Cu).Handle(new(), default), p => Assert.Null(p.HourlyRate));
        Assert.All(await new ListPositionsHandler(w.Db, w.As("yonetici").Cu).Handle(new(), default), p => Assert.Equal(100, p.HourlyRate));
    }

    // ── Personel ──

    [Fact]
    public async Task Kanun_Denetimi_Ve_Gerekce_Yalniz_Kendi_Subesinin_Yoneticisine_Acik()
    {
        var w = await SetupAsync();
        var from = new DateTime(2027, 1, 4, 0, 0, 0, DateTimeKind.Utc);
        ScheduleComplianceQuery Read(Guid b) => new(b, from, from.AddDays(7));
        SetLaborReasonCommand Write(Guid b) => new(b, w.Id["personel"], 1, new(2027, 1, 4), "x");
        await w.As("kidemli").Check(Read(w.A));
        await w.Check(Write(w.A));
        await w.Denied(Read(w.B));
        await w.Denied(Write(w.B));
        await w.Check(new GetLaborCheckSettingsQuery());
        await w.As("yonetici").Denied(new UpdateLaborCheckSettingsCommand(0, 0, []));   // sıkılığı yalnız sahip seçer
        await w.As("sahip").Check(new UpdateLaborCheckSettingsCommand(0, 0, []));
        await w.As("personel").Denied(Read(w.A));
        await w.Denied(Write(w.A));
    }

    [Fact]
    public async Task Hafta_Sablonu_Yalniz_Kendi_Subesinin_Cizelge_Yoneticisine_Acik()
    {
        var w = await SetupAsync();
        var mine = (await w.Add(new ScheduleTemplate { TenantId = w.Tenant, BranchId = w.A, Name = "A" })).Id;
        var theirs = (await w.Add(new ScheduleTemplate { TenantId = w.Tenant, BranchId = w.B, Name = "B" })).Id;
        object[] On(Guid branch, Guid id) =>
        [
            new ListScheduleTemplatesQuery(branch), new SaveScheduleTemplateCommand(branch, new(2027, 1, 4), "x"),
            new RenameScheduleTemplateCommand(id, "x"), new DeleteScheduleTemplateCommand(id), new ApplyScheduleTemplateCommand(id, new(2027, 1, 4)),
            new DeleteDraftsCommand(branch, [Guid.NewGuid()])
        ];
        foreach (var r in On(w.A, mine)) { await w.As("kidemli").Check(r); await w.As("personel").Denied(r); }
        foreach (var r in On(w.B, theirs)) { await w.As("yonetici").Denied(r); await w.As("sahip").Check(r); }
        await w.As("kidemli").Check(new GetPublishReminderQuery());
        await w.As("yonetici").Denied(new UpdatePublishReminderCommand(7));
        await w.As("sahip").Check(new UpdatePublishReminderCommand(7));
    }

    [Fact]
    public async Task Ortak_Kontrol_Listesini_Yalniz_Butun_Subelere_Yetkili_Olan_Degistirir()
    {
        var w = await SetupAsync();
        async Task<Guid> List(Guid? branch) => (await w.Add(new Checklist { TenantId = w.Tenant, Name = "L", BranchId = branch })).Id;
        CreateChecklistCommand New(Guid? branch) => new(ChecklistType.Opening, "L", [new("x")], 127, branch);
        UpdateChecklistCommand Edit(Guid id, Guid? branch) => new(id, ChecklistType.Opening, "L", [new("x")], 127, branch);
        var (shared, mine, theirs) = (await List(null), await List(w.A), await List(w.B));

        w.As("yonetici");
        await w.Check(New(w.A)); await w.Check(Edit(mine, w.A)); await w.Check(new DeleteChecklistCommand(mine));
        foreach (var r in new object[] { New(null), New(w.B), Edit(shared, w.A), Edit(mine, null), Edit(mine, w.B), Edit(theirs, w.A),
                     new DeleteChecklistCommand(shared), new DeleteChecklistCommand(theirs) }) await w.Denied(r);
        w.As("kidemli");
        await w.Denied(New(w.A));
        w.As("sahip");
        foreach (var r in new object[] { New(null), Edit(shared, w.B), new DeleteChecklistCommand(theirs) }) await w.Check(r);
        w.As("personel");
        await w.Check(new MyChecklistsQuery());
    }

    [Fact]
    public async Task Hijyen_Defterini_Kidemli_Kendi_Subesinde_Acar_Personel_Acamaz()
    {
        var w = await SetupAsync();
        LogbookQuery Book(Guid branch) => new(branch, new DateOnly(2026, 6, 1), new DateOnly(2026, 6, 30));
        async Task<Guid> Run(Guid branch) => (await w.Add(new ChecklistRun { TenantId = w.Tenant, BranchId = branch, ChecklistName = "L" })).Id;
        var (mine, theirs) = (await Run(w.A), await Run(w.B));

        w.As("kidemli");
        await w.Check(Book(w.A)); await w.Denied(Book(w.B));
        w.As("personel");
        await w.Denied(Book(w.A));
        await w.Check(new CorrectReadingCommand(mine, Guid.NewGuid(), "x"));
        await w.Denied(new CorrectReadingCommand(theirs, Guid.NewGuid(), "x"));
    }

    [Fact]
    public async Task Yerine_Bul_Kendi_Subesinin_Cizelge_Yoneticisine_Yanit_Personele_Acik()
    {
        var w = await SetupAsync();
        object[] On(Guid branch, Guid shift) =>
            [new ShiftCoverQuery(shift), new OpenCoversQuery(branch), new AskCoverCommand(shift, [w.Id["personel"]], null), new CancelCoverCommand(shift)];
        var (mine, theirs) = ((await Shift(w, w.A, "personel")).Id, (await Shift(w, w.B, null)).Id);
        foreach (var r in On(w.A, mine)) { await w.As("kidemli").Check(r); await w.As("personel").Denied(r); }
        foreach (var r in On(w.B, theirs)) { await w.As("yonetici").Denied(r); await w.As("sahip").Check(r); }
        await w.As("personel").Check(new MyCoverOffersQuery());
        await w.Check(new RespondCoverCommand(Guid.NewGuid(), true));
    }

    [Fact]
    public async Task Personel_Calismadigi_Subede_Islem_Yapamaz()
    {
        var w = (await SetupAsync()).As("personel");
        await w.Check(new ClockInCommand(w.A, ClockMethod.Manual));
        await w.Denied(new ClockInCommand(w.B, ClockMethod.Manual));
        await w.Denied(new ListShiftNotesQuery(w.B, null, null));
        await w.Denied(new TakeShiftCommand((await Shift(w, w.B, null)).Id));
        await w.Denied(new ListStaffQuery());
        // Sahip onu bugün B şubesine yazdıysa giriş açılır.
        await Shift(w, w.B, "personel", BusinessTime.Now().AddMinutes(-10));
        await w.Check(new ClockInCommand(w.B, ClockMethod.Manual));
    }

    [Fact]
    public async Task Personel_Kontrol_Listesi_Ve_Notlari_Yalniz_Kendi_Subesinde_Kullanir()
    {
        var w = (await SetupAsync()).As("personel");
        async Task<ChecklistRun> Run(Guid branch) => await w.Add(new ChecklistRun
        {
            TenantId = w.Tenant, BranchId = branch, ChecklistId = Guid.NewGuid(), ChecklistName = "Açılış",
            RunDate = new(2027, 1, 4), Items = [new ChecklistRunItem { TenantId = w.Tenant, Text = "Işıklar" }]
        });
        var mine = await Run(w.A);
        var other = await Run(w.B);

        await w.Check(new ListChecklistRunsQuery(w.A, null, null, null));
        await w.Check(new StartChecklistRunCommand(Guid.NewGuid(), w.A, null));
        await w.Check(new GetChecklistRunQuery(mine.Id));
        await w.Check(new CheckChecklistItemCommand(mine.Id, mine.Items.First().Id, true, null));
        await w.Check(new Shift.Application.Features.ChecklistRuns.Comment.CommentChecklistItemCommand(mine.Id, mine.Items.First().Id, "not"));
        await w.Check(new ListShiftNotesQuery(w.A, null, null));
        await w.Check(new CreateShiftNoteCommand(w.A, null, "Süt bitti"));

        await w.Denied(new ListChecklistRunsQuery(w.B, null, null, null));
        await w.Denied(new StartChecklistRunCommand(Guid.NewGuid(), w.B, null));
        await w.Denied(new GetChecklistRunQuery(other.Id));
        await w.Denied(new CheckChecklistItemCommand(other.Id, other.Items.First().Id, true, null));
        await w.Denied(new Shift.Application.Features.ChecklistRuns.Comment.CommentChecklistItemCommand(other.Id, other.Items.First().Id, "not"));
        await w.Denied(new CreateShiftNoteCommand(w.B, null, "Süt bitti"));
        // Şablonları yönetici hazırlar.
        await w.Denied(new CreateChecklistCommand(ChecklistType.Opening, "Açılış", [new("Işıklar")]));
    }

    [Fact]
    public async Task Personel_Yalniz_Kendi_Gorevine_Erisir()
    {
        var w = await SetupAsync();
        async Task<Guid> Task_(string? who) => (await w.Add(new TaskItem
        {
            TenantId = w.Tenant, BranchId = w.A, Title = "t", AssignedUserId = who is null ? null : w.Id[who]
        })).Id;
        var mine = await Task_("personel");
        var others = await Task_("personel2");
        var pool = await Task_(null);
        w.As("personel");
        await w.Check(new MoveTaskCommand(mine, TaskItemStatus.Done));
        await w.Check(new MoveTaskCommand(pool, TaskItemStatus.Done));
        await w.Denied(new MoveTaskCommand(others, TaskItemStatus.Done));
        await w.Check(new Shift.Application.Features.Tasks.Reply.ReplyTaskCommand(mine, "x"));
        await w.Denied(new Shift.Application.Features.Tasks.Reply.ReplyTaskCommand(others, "x"));
        await w.Denied(new ListAttachmentsQuery(AttachmentOwnerType.Task, others));
        await w.As("kidemli").Check(new MoveTaskCommand(others, TaskItemStatus.Done));
    }

    [Fact]
    public async Task Vardiya_Defteri_Gizli_Not_Ozet_Ve_Nottan_Gorev()
    {
        var w = await SetupAsync();
        async Task<Guid> Note(Guid branch, bool secret, string by) => (await w.Add(new ShiftNote
        {
            TenantId = w.Tenant, BranchId = branch, Content = "x", Category = NoteCategory.Equipment, ManagersOnly = secret, CreatedByUserId = w.Id[by]
        })).Id;
        var (open, secret, own, far) = (await Note(w.A, false, "personel2"), await Note(w.A, true, "personel2"), await Note(w.A, true, "personel"), await Note(w.B, false, "sahip"));
        object[] On(Guid id) => [new ResolveShiftNoteCommand(id, true), new DeleteShiftNoteCommand(id, false)];
        CreateTaskCommand Task_(Guid id) => new(w.A, "t", null, null, TaskPriority.Low, TaskCategory.Technical, null, null, id);
        var today = DateOnly.FromDateTime(BusinessTime.Now());

        w.As("personel");
        foreach (var r in On(open).Concat(On(own))) await w.Check(r);
        foreach (var r in On(secret).Concat(On(far))) await w.Denied(r);
        await w.Check(new ReadShiftNotesCommand(w.A, [open]));
        await w.Check(new NoteSubjectsQuery(w.A, NoteCategory.Equipment));
        await w.Denied(new ReadShiftNotesCommand(w.B, [far]));
        await w.Denied(new NoteSubjectsQuery(w.B, NoteCategory.Equipment));
        await w.Denied(new DaySummaryQuery(w.A, today));   // geç gelenlerin adı personele açılmaz
        await w.Denied(Task_(open));

        w.As("kidemli");
        await w.Check(new DaySummaryQuery(w.A, today));
        await w.Check(Task_(open));
        await w.Denied(Task_(secret));
        foreach (var r in On(secret)) await w.Denied(r);

        w.As("yonetici");
        await w.Check(Task_(secret));
        foreach (var r in On(secret)) await w.Check(r);
        await w.Denied(new DaySummaryQuery(w.B, today));
        await w.Denied(Task_(far));
    }

    [Fact]
    public async Task Vardiya_Nabzi_Kidemliye_Kapali_Kendi_Cevabi_Herkese_Acik()
    {
        var w = await SetupAsync();
        var today = DateOnly.FromDateTime(BusinessTime.Now());
        foreach (var who in new[] { "personel", "kidemli" })
        {
            w.As(who);
            await w.Check(new MyPulseQuery());
            await w.Check(new SavePulseCommand(Guid.NewGuid(), 3));
            await w.Check(new MyThanksQuery());
            await w.Denied(new PulseWeekQuery(w.A, today));
            await w.Denied(new SayThanksCommand(w.A, w.Id["personel2"], today, "Eline sağlık"));
            await w.Denied(new UpdatePulseSettingsCommand(false, false));
        }
        w.As("yonetici");
        await w.Check(new PulseWeekQuery(w.A, today));
        await w.Denied(new PulseWeekQuery(w.B, today));
        await w.Denied(new UpdatePulseSettingsCommand(false, false));
        await w.As("sahip").Check(new UpdatePulseSettingsCommand(false, false));
    }

    [Fact]
    public async Task Kazanc_Gorunurlugunu_Yalniz_Sahip_Degistirir_Kendi_Saatini_Herkes_Gorur()
    {
        var w = await SetupAsync();
        foreach (var who in new[] { "personel", "kidemli", "yonetici" })
        {
            w.As(who);
            await w.Check(new MyHoursQuery(null));
            await w.Denied(new UpdatePayVisibilityCommand(false));
        }
        await w.As("personel").Denied(new GetPayVisibilityQuery());
        await w.As("sahip").Check(new UpdatePayVisibilityCommand(false));
    }
}
