using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Authorization;
using Shift.Application.Common.Exceptions;
using Shift.Application.Features.Announcements.Create;
using Shift.Application.Features.Announcements.List;
using Shift.Application.Features.Availabilities.Pending;
using Shift.Application.Features.Branches.Create;
using Shift.Application.Features.Branches.List;
using Shift.Application.Features.ChecklistRuns.Logbook;
using Shift.Application.Features.Checklists.Create;
using Shift.Application.Features.Overtime.Close;
using Shift.Application.Features.Overtime.Records.List;
using Shift.Application.Features.Overtime.Summary;
using Shift.Application.Features.Positions.Create;
using Shift.Application.Features.Positions.List;
using Shift.Application.Features.Pulse;
using Shift.Application.Features.Roles;
using Shift.Application.Features.ShiftNotes.List;
using Shift.Application.Features.ShiftPool.Pending;
using Shift.Application.Features.Shifts.List;
using Shift.Application.Features.Shifts.PublishWeek;
using Shift.Application.Features.Staff.Create;
using Shift.Application.Features.Staff.Deactivate;
using Shift.Application.Features.Staff.List;
using Shift.Application.Features.Staff.UpdateAccess;
using Shift.Application.Features.Tasks.List;
using Shift.Application.Features.TimeClocks.Approve;
using Shift.Application.Features.TimeClocks.List;
using Shift.Application.Features.TimeOff.Create;
using Shift.Application.Features.TimeOff.Decide;
using Shift.Application.Features.TimeOff.Pending;
using Shift.Application.Features.Tips;
using Shift.Application.Features.Training;
using Shift.Domain.Entities;
using Shift.Infrastructure.Persistence;

namespace Shift.Tests;

// İşletmenin kendi rolleri: seçilen iş açılır, gerisi kapalı kalır; kimse kendisinden yetkilisine karışamaz.
public class CustomRoleTests
{
    private readonly Guid _tenant = Guid.NewGuid();
    private readonly FakeTenantProvider _tenants = new();
    private readonly FakeCurrentUserProvider _me = new();
    private readonly ShiftDbContext _db;
    private readonly Dictionary<string, Guid> _id = [];
    private readonly Branch _a, _b;
    private readonly CustomRole _role, _other;

    public CustomRoleTests()
    {
        _tenants.CurrentTenantId = _tenant;
        _db = new ShiftDbContext(new DbContextOptionsBuilder<ShiftDbContext>().UseInMemoryDatabase(Guid.NewGuid().ToString()).Options, _tenants);
        _db.AddRange(_a = new Branch { Name = "A" }, _b = new Branch { Name = "B" });
        var roles = Enum.GetValues<RoleType>().ToDictionary(t => t, t => new Role { Type = t, Name = t.ToString() });
        _db.AddRange(roles.Values);
        _db.AddRange(_role = new CustomRole { Name = "Şef barista", Permissions = Permission.Tasks },
            _other = new CustomRole { Name = "Muhasebe", Permissions = Permission.Pay, UnderManager = false });
        void Person(string name, RoleType role, Guid? branch, CustomRole? custom = null)
        {
            var u = new User { FullName = name, Email = name + "@x.com", PasswordHash = "x", IsActive = true, HourlyRateOverride = 150, EmailVerifiedAt = DateTime.UtcNow, CustomRoleId = custom?.Id };
            _db.Add(u);
            _db.Add(new UserRole { UserId = u.Id, RoleId = roles[role].Id });
            if (branch is { } b) _db.Add(new UserBranch { UserId = u.Id, BranchId = b });
            _id[name] = u.Id;
        }
        Person("sahip", RoleType.Owner, null);
        Person("yonetici", RoleType.Manager, _a.Id);
        Person("kidemli", RoleType.AssistantManager, _a.Id);
        Person("personel", RoleType.Staff, _a.Id);
        Person("personelB", RoleType.Staff, _b.Id);
        Person("sef", RoleType.Custom, _a.Id, _role);
        Person("muhasebe", RoleType.Custom, _a.Id, _other);
        _db.SaveChangesAsync().GetAwaiter().GetResult(); // işletme kimliğini yazan yol
    }

    private CustomRoleTests As(string who) { _me.CurrentUserId = _id[who]; return this; }
    private Task Check(object r) => new AccessPolicy(_db, _me).CheckAsync(r, default);
    private Task Denied(object r) => Assert.ThrowsAsync<ForbiddenAccessException>(() => Check(r));
    private async Task Give(Permission p) { _role.Permissions = p; await _db.SaveChangesAsync(); }
    private async Task<Guid> Leave(string who)
    {
        var t = new TimeOffRequest { UserId = _id[who], StartDate = new(2027, 1, 4), EndDate = new(2027, 1, 5), Status = TimeOffStatus.Pending };
        _db.Add(t);
        await _db.SaveChangesAsync();
        return t.Id;
    }

    [Fact]
    public async Task Her_Izin_Yalniz_Kendi_Isini_Acar()
    {
        var clock = new TimeClock { UserId = _id["personel"], BranchId = _a.Id, CheckInTime = new DateTime(2027, 1, 4, 9, 0, 0, DateTimeKind.Utc) };
        _db.Add(clock);
        await _db.SaveChangesAsync();
        var (a, day, monday) = (_a.Id, new DateOnly(2027, 1, 4), new DateTime(2027, 1, 4, 0, 0, 0, DateTimeKind.Utc));
        (Permission Opens, object Request)[] work =
        [
            (Permission.Schedule, new PublishWeekCommand(a, monday, monday.AddDays(7))),
            (Permission.ShiftRequests, new PendingShiftSwapsQuery()),
            (Permission.Pay, new Shift.Application.Features.PayrollFiles.PayrollFileQuery(day)),
            (Permission.TimeOff, new PendingTimeOffQuery()),
            (Permission.TimeOff, new PendingAvailabilitiesQuery()),
            (Permission.TimeClock, new ListTimeClocksQuery(false, a, null, null)),
            (Permission.ClockFix, new ApproveTimeClockCommand(clock.Id, true, false)),
            (Permission.Team, new CreateStaffCommand("Yeni", "yeni@x.com", RoleType.Staff, [a], null)),
            (Permission.Team, new CreatePositionCommand("Kasa", null, null)),
            (Permission.Pay, new ListOvertimeRecordsQuery(null, null, null)),
            (Permission.Pay | Permission.Reports, new GetOvertimeSummaryQuery(_id["personel"], day, day)),
            (Permission.Tips, new TipBoardQuery(a)),
            (Permission.Tasks, new ListTasksQuery(a, null, null)),
            (Permission.Training, new TrainingBoardQuery(a)),
            (Permission.TrainingCards, new SaveTrainingCardCommand(null, a, null, "Latte", ["Sütü ısıt"], null, null, false)),
            (Permission.Checklists, new CreateChecklistCommand(ChecklistType.Opening, "Açılış", [], BranchId: a)),
            (Permission.Hygiene, new LogbookQuery(a, day, day)),
            (Permission.Announcements, new ListAnnouncementsQuery(a, null)),
            (Permission.Pulse, new PulseWeekQuery(a, day)),
            (Permission.ClockSettings, new Shift.Application.Features.TimeClocks.Qr.UpdateClockModeCommand(true, true)),
            (Permission.DayClose, new Shift.Application.Features.DayClosing.DayCloseHistoryQuery(a)),
            (Permission.Documents, new Shift.Application.Features.Documents.DocumentBoardQuery(a)),
            (Permission.Stock, new Shift.Application.Features.Stock.StockBoardQuery(a)),
        ];
        // Seçilebilen her iznin burada bir karşılığı var (yönetici notları aşağıda ayrıca denenir).
        Assert.Equal(Permissions.All, work.Aggregate(Permission.ManagerNotes, (all, x) => all | x.Opens));
        As("sef");
        foreach (var p in Enum.GetValues<Permission>().Where(p => p != Permission.None))
        {
            await Give(p);
            foreach (var (opens, request) in work)
                if ((opens & p) != 0) await Check(request); else await Denied(request);
            await Check(new ListShiftsQuery(a, monday, monday.AddDays(7)));       // panelin ortak listeleri
            await Check(new ListBranchesQuery());
            await Denied(new ListShiftsQuery(_b.Id, monday, monday.AddDays(7)));  // başka şube hiçbir izinle açılmaz
            await Denied(new CreateBranchCommand("C", null, null, null));
            await Denied(new CloseOvertimePeriodCommand(_id["personel"], day, day));
            await Denied(new ListRolesQuery());
            await Denied(new SaveRoleCommand(_role.Id, "x", Permissions.All));
            await Denied(new UpdateStaffAccessCommand(_id["sef"], RoleType.Manager, [a]));
        }
    }

    [Fact]
    public async Task Ucret_Ve_Yonetici_Notu_Yalniz_Izni_Olana_Gorunur()
    {
        _db.AddRange(new Position { Name = "Barista", HourlyRate = 100 },
            new ShiftNote { BranchId = _a.Id, NoteDate = new(2027, 1, 4), Content = "gizli", ManagersOnly = true, CreatedByUserId = _id["yonetici"] });
        await _db.SaveChangesAsync();
        async Task<(decimal? Rate, decimal? Position, int Notes)> Sees() => (
            (await new ListStaffHandler(_db, _me).Handle(new(), default)).Single(s => s.FullName == "personel").HourlyRateOverride,
            (await new ListPositionsHandler(_db, _me).Handle(new(), default)).Single().HourlyRate,
            (await new ListShiftNotesHandler(_db, _me).Handle(new ListShiftNotesQuery(_a.Id, null, null), default)).Count);
        As("sef");
        Assert.Equal((null, null, 0), await Sees());
        await Give(Permission.Pay);
        Assert.Equal((150, 100, 0), await Sees());
        Assert.Null((await new ListStaffHandler(_db, _me).Handle(new(), default)).Single(s => s.FullName == "yonetici").HourlyRateOverride);
        await Give(Permission.ManagerNotes);
        Assert.Equal((null, null, 1), await Sees());
    }

    [Fact]
    public async Task Karar_Sirasi_Ozel_Roldeki_Yalniz_Kidemli_Ve_Personele_Karar_Verir()
    {
        await Give(Permissions.All);
        foreach (var (who, by, ok) in new[]
        {
            ("personel", "sef", true), ("kidemli", "sef", true), ("sef", "sef", false), ("yonetici", "sef", false),
            ("muhasebe", "sef", false), ("personelB", "sef", false),
            ("sef", "yonetici", true), ("muhasebe", "yonetici", false), ("sef", "sahip", true), ("muhasebe", "sahip", true)
        })
        {
            var decide = new DecideTimeOffCommand(await Leave(who), TimeOffDecision.Approve, null);
            As(by);
            if (ok) await Check(decide); else await Denied(decide);
            Assert.Equal(ok, (await new ListStaffHandler(_db, _me).Handle(new(), default)).SingleOrDefault(s => s.FullName == who)?.CanDecide ?? false);
        }
        // Kendisinden yetkilisini ekleyemez, kapatamaz.
        As("sef");
        await Denied(new DeactivateStaffCommand(_id["yonetici"]));
        foreach (var role in new[] { RoleType.Manager, RoleType.AssistantManager, RoleType.Trainer, RoleType.Custom })
            await Denied(new CreateStaffCommand("Yeni", "yeni@x.com", role, [_a.Id], null, CustomRoleId: _role.Id));
        await As("yonetici").Denied(new CreateStaffCommand("Yeni", "yeni@x.com", RoleType.Custom, [_a.Id], null, CustomRoleId: _role.Id));
        await As("sahip").Check(new CreateStaffCommand("Yeni", "yeni@x.com", RoleType.Custom, [_a.Id], null, CustomRoleId: _role.Id));
    }

    [Theory]
    [InlineData("personel", new[] { "yonetici", "sef" })]
    [InlineData("sef", new[] { "yonetici" })]
    [InlineData("muhasebe", new[] { "sahip" })]
    [InlineData("yonetici", new[] { "sahip" })]
    public async Task Izin_Bildirimi_Yalniz_Karar_Verebilene_Gider(string requester, string[] expected)
    {
        await Give(Permission.TimeOff);
        As(requester);
        await new CreateTimeOffHandler(_db, _me).Handle(new CreateTimeOffCommand(new(2027, 1, 4), new(2027, 1, 5), default, null), default);
        Assert.Equal(expected.Order(), await _db.Notifications.Join(_db.Users, n => n.UserId, u => u.Id, (n, u) => u.FullName).OrderBy(n => n).ToArrayAsync());
    }

    [Fact]
    public async Task Rol_Kaydedilir_Hemen_Gecer_Kullanilirken_Silinmez()
    {
        var roles = new RoleHandlers(_db);
        var access = new UpdateStaffAccessHandler(_db);
        var id = await roles.Handle(new SaveRoleCommand(null, " Vardiya amiri ", Permission.ClockFix | Permission.TrainingCards), default);
        var saved = (await roles.Handle(new ListRolesQuery(), default)).Single(r => r.Id == id);
        Assert.Equal(("Vardiya amiri", Permission.ClockFix | Permission.TimeClock | Permission.TrainingCards | Permission.Training), (saved.Name, saved.Permissions));
        await Assert.ThrowsAsync<InvalidOperationException>(() => roles.Handle(new SaveRoleCommand(null, "VARDİYA AMİRİ", Permission.Tasks), default));

        await access.Handle(new(_id["personel"], RoleType.Custom, [_a.Id], CustomRoleId: id), default);
        await As("personel").Check(new ListTimeClocksQuery(false, _a.Id, null, null));
        await roles.Handle(new SaveRoleCommand(id, "Vardiya amiri", Permission.Tasks), default);
        await Denied(new ListTimeClocksQuery(false, _a.Id, null, null));

        await Assert.ThrowsAsync<InvalidOperationException>(() => roles.Handle(new DeleteRoleCommand(id), default));
        var user = await _db.Users.FirstAsync(u => u.FullName == "personel");
        user.IsActive = false; // ayrılan kişi rolü tutmaz
        await _db.SaveChangesAsync();
        await roles.Handle(new DeleteRoleCommand(id), default);
        Assert.Null(user.CustomRoleId);
        Assert.Equal(RoleType.Staff, Assert.Single(await _db.UserRoles.Where(r => r.UserId == user.Id).Select(r => r.Role.Type).ToListAsync()));

        await access.Handle(new(_id["sef"], RoleType.Staff, [_a.Id], CustomRoleId: _role.Id), default);
        Assert.Null((await _db.Users.FirstAsync(u => u.FullName == "sef")).CustomRoleId); // hazır role dönünce iz kalmaz
        await As("sef").Denied(new ListTasksQuery(_a.Id, null, null));
    }

    [Fact]
    public async Task Baska_Isletmenin_Rolu_Gorunmez_Ve_Verilemez()
    {
        _tenants.CurrentTenantId = Guid.NewGuid();
        var foreign = await new RoleHandlers(_db).Handle(new SaveRoleCommand(null, "Yabancı", Permission.Pay), default);
        _tenants.CurrentTenantId = _tenant;
        Assert.DoesNotContain(await new RoleHandlers(_db).Handle(new ListRolesQuery(), default), r => r.Id == foreign);
        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            new UpdateStaffAccessHandler(_db).Handle(new(_id["personel"], RoleType.Custom, [_a.Id], CustomRoleId: foreign), default));
        await Assert.ThrowsAsync<KeyNotFoundException>(() => new RoleHandlers(_db).Handle(new DeleteRoleCommand(foreign), default));
    }

    [Theory]
    [InlineData("Şef", Permission.Tasks, true)]
    [InlineData(" ", Permission.Tasks, false)]
    [InlineData("yönetici", Permission.Tasks, false)] // hazır rolün adı
    [InlineData("Şef", Permission.None, false)]
    [InlineData("Şef", (Permission)(1 << 21), false)]
    public void Gecersiz_Rol_Reddedilir(string name, Permission permissions, bool ok)
        => Assert.Equal(ok, new SaveRoleValidator().Validate(new SaveRoleCommand(null, name, permissions)).IsValid);
}
