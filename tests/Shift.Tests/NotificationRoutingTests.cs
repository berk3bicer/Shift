using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Authorization;
using Shift.Application.Common.Exceptions;
using Shift.Application.Common.Services;
using Shift.Application.Features.Account;
using Shift.Application.Features.TimeClocks.Breaks;
using Shift.Application.Features.TimeClocks.Qr;
using Shift.Domain.Entities;
using Shift.Infrastructure.Background;
using Shift.Infrastructure.Persistence;

namespace Shift.Tests;

// Günlük iş bildirimi kime gider: müdür → (seçtiyse) sahip; müdür yoksa sahip.
public class NotificationRoutingTests
{
    private readonly Guid _t = Guid.NewGuid();
    private readonly ShiftDbContext _db;
    private readonly Dictionary<string, Guid> _id = new();
    private readonly Branch _a, _b;
    private readonly FakeCurrentUserProvider _cu = new();

    public NotificationRoutingTests()
    {
        _db = new(new DbContextOptionsBuilder<ShiftDbContext>().UseInMemoryDatabase(Guid.NewGuid().ToString()).Options,
            new FakeTenantProvider { CurrentTenantId = _t });
        _a = new Branch { TenantId = _t, Name = "A" };
        _b = new Branch { TenantId = _t, Name = "B" };
        _db.AddRange(_a, _b);
        _db.AddRange(BreakType.Defaults(_t));
        _db.SaveChanges();
        Person("sahip", RoleType.Owner);
        Person("elif", RoleType.Staff, _a);
    }

    private User Person(string name, RoleType type, params Branch[] branches) => Person(name, type, null, branches);
    private User Person(string name, RoleType type, CustomRole? custom, params Branch[] branches)
    {
        var role = _db.Roles.Local.FirstOrDefault(r => r.Type == type) ?? _db.Add(new Role { Type = type, Name = type.ToString() }).Entity;
        var u = new User { TenantId = _t, FullName = name, Email = name + "@x.com", PasswordHash = "x", CustomRoleId = custom?.Id };
        _db.AddRange(u, new UserRole { TenantId = _t, UserId = u.Id, Role = role });
        foreach (var b in branches) _db.Add(new UserBranch { TenantId = _t, UserId = u.Id, BranchId = b.Id });
        _db.SaveChanges();
        _id[name] = u.Id;
        return u;
    }

    private CustomRole Custom(string name, Permission permissions, bool underManager = true)
    {
        var role = _db.Add(new CustomRole { TenantId = _t, Name = name, Permissions = permissions.Complete(), UnderManager = underManager }).Entity;
        _db.SaveChanges();
        return role;
    }

    private void Chooses(string owner, bool on = true)
    {
        _db.Users.Single(u => u.Id == _id[owner]).RunsDailyWork = on;
        _db.SaveChanges();
    }

    private void Passive(string who)
    {
        _db.Users.Single(u => u.Id == _id[who]).IsActive = false;
        _db.SaveChanges();
    }

    private async Task<string> Told(NotificationType type)
    {
        await _db.SaveChangesAsync();
        var ids = await _db.Notifications.IgnoreQueryFilters().Where(n => n.Type == type).Select(n => n.UserId).ToListAsync();
        _db.RemoveRange(_db.Notifications.IgnoreQueryFilters());
        await _db.SaveChangesAsync();
        return string.Join(",", _id.Where(p => ids.Contains(p.Value)).Select(p => p.Key).Order(StringComparer.Ordinal));
    }

    // Üç yol da aynı kurala uyar: karar bekleyen talep, haber, süpürme.
    private async Task<string> Approval(string from, NotificationType type = NotificationType.TimeOffRequested, Permission permission = Permission.TimeOff)
    {
        await Notifier.AddToApproversAsync(_db, _a.Id, [_id[from]], permission, type, "x", null, default);
        return await Told(type);
    }

    private async Task<string> News(string? about = "elif")
    {
        await Notifier.AddToManagersAsync(_db, _a.Id, about is null ? null : _id[about], Permission.TimeClock, NotificationType.LateClockIn, "x", null, default);
        return await Told(NotificationType.LateClockIn);
    }

    private async Task<string> Sweep(string who = "elif")
    {
        var now = new DateTime(2026, 6, 1, 12, 0, 0, DateTimeKind.Utc);
        _db.RemoveRange(_db.Shifts);
        _db.Add(new Shift.Domain.Entities.Shift
        {
            TenantId = _t, BranchId = _a.Id, PositionId = Guid.NewGuid(), UserId = _id[who],
            StartTime = now.AddMinutes(-30), EndTime = now.AddHours(4), Status = ShiftStatus.Published
        });
        if (!_db.Tenants.Any()) _db.Add(new Tenant { Id = _t, Name = "K" });
        await _db.SaveChangesAsync();
        await ReminderSweep.RunAsync(_db, now, default);
        return await Told(NotificationType.NoShow);
    }

    private async Task<(string, string, string)> All() => (await Approval("elif"), await News(), await Sweep());
    private static (string, string, string) Same(string who) => (who, who, who);

    [Fact]
    public async Task Mudur_Varsa_Sahip_Almaz_Secerse_O_Da_Alir_Mudur_Yoksa_Sahibe_Gider()
    {
        Assert.Equal(Same("sahip"), await All()); // tek başına işleten: ayar yapmadan alır
        Person("mudur", RoleType.Manager, _a);
        Assert.Equal(Same("mudur"), await All());
        Chooses("sahip");
        Assert.Equal(Same("mudur,sahip"), await All());
        Chooses("sahip", false);
        Passive("mudur");
        Assert.Equal(Same("sahip"), await All());
    }

    [Fact]
    public async Task Iki_Sahipten_Yalniz_Secen_Alir()
    {
        Person("ortak", RoleType.Owner);
        Assert.Equal(Same("ortak,sahip"), await All());
        Chooses("ortak");
        Assert.Equal(Same("ortak"), await All());
        Person("mudur", RoleType.Manager, _a);
        Assert.Equal(Same("mudur,ortak"), await All());
    }

    [Fact]
    public async Task Baska_Subenin_Muduru_Sayilmaz()
    {
        Person("mudurB", RoleType.Manager, _b);
        Assert.Equal(Same("sahip"), await All());
        Person("mudurA", RoleType.Manager, _a);
        Assert.Equal(Same("mudurA"), await All());
    }

    [Fact]
    public async Task Ozel_Rol_Izniyle_Mudur_Sayilir_Egitmen_Sayilmaz()
    {
        Person("egitmen", RoleType.Trainer, _a);
        Assert.Equal(Same("sahip"), await All());
        Person("sef", RoleType.Custom, Custom("Şef", Permission.TimeOff | Permission.TimeClock), _a);
        Assert.Equal(Same("sef"), await All());
        Assert.Equal("sahip", await Approval("elif", permission: Permission.ShiftRequests)); // o izni yok
        Assert.Equal("sahip", await Approval("egitmen")); // eğitmene yalnız sahip karar verir
        Assert.Equal("sahip", await Approval("sef"));     // özel roldekiler birbirine karar veremez
    }

    [Fact]
    public async Task Gelmeyen_Ve_Gec_Kalan_Mudurun_Kendisine_Degil_Sahibe_Gider()
    {
        Person("mudur", RoleType.Manager, _a);
        Assert.Equal("sahip", await News("mudur"));
        Assert.Equal("sahip", await Sweep("mudur"));
    }

    [Theory]
    [InlineData(NotificationType.ClockRequested)]
    [InlineData(NotificationType.BreakRequested)]
    [InlineData(NotificationType.LateLeft)]
    public async Task Mudurun_Giris_Cikis_Mola_Istegi_Sahibe_Gitmez(NotificationType type)
    {
        Person("mudur", RoleType.Manager, _a);
        Assert.Equal("", await Approval("mudur", type, Permission.ClockFix));
        Assert.Equal("sahip", await Approval("mudur")); // kendi izin talebi sahibe gider
        Chooses("sahip");
        Assert.Equal("sahip", await Approval("mudur", type, Permission.ClockFix));
    }

    [Fact]
    public async Task Karar_Verecek_Mudur_Varsa_Ona_Gider_Giris_Duzeltemeyen_Rol_Icin_Sahibe()
    {
        Person("sef", RoleType.Custom, Custom("Şef", Permission.ClockFix), _a);
        Assert.Equal("", await Approval("sef", NotificationType.ClockRequested, Permission.ClockFix));
        Person("kasa", RoleType.Custom, Custom("Kasa", Permission.Checklists), _a);
        Assert.Equal("sahip", await Approval("kasa", NotificationType.ClockRequested, Permission.ClockFix));
        Person("mudur", RoleType.Manager, _a);
        Assert.Equal("mudur", await Approval("sef", NotificationType.ClockRequested, Permission.ClockFix));
    }

    // Kimsenin karar vermeyeceği müdür molası beklemeden başlar; dönüşü yine onay bekler.
    [Fact]
    public async Task Mudurun_Molasi_Beklemez_Donusu_Bekler_Sahip_Yurutuyorsa_Istek_Olur()
    {
        Person("mudur", RoleType.Manager, _a);
        _db.Add(new TimeClock { TenantId = _t, UserId = _id["mudur"], BranchId = _a.Id, CheckInTime = BusinessTime.Now().AddHours(-1), Method = ClockMethod.QR });
        await _db.SaveChangesAsync();
        _cu.CurrentUserId = _id["mudur"];
        var meal = _db.BreakTypes.Single(t => t.SortOrder == 0).Id;
        Task<BreakResult> Start() => new StartBreakHandler(_db, _cu).Handle(new(ClockMethod.Request, BreakTypeId: meal), default);
        Task<ClockRule> Rule() => new ClockRuleHandler(_db, _cu).Handle(new(), default);

        var rule = await Rule();
        Assert.Equal((true, false), (rule.NeedsApproval, rule.BreakNeedsApproval));
        Assert.False((await Start()).Waiting);
        Assert.True((await new EndBreakHandler(_db, _cu).Handle(new(ClockMethod.Request), default)).EndPending);
        Assert.Equal("", await Told(NotificationType.BreakRequested));

        Chooses("sahip");
        Assert.True((await Rule()).BreakNeedsApproval);
        Assert.True((await Start()).Waiting);
        Assert.Equal("sahip", await Told(NotificationType.BreakRequested));
    }

    [Fact]
    public async Task Gunluk_Is_Secimini_Yalniz_Sahip_Gorur_Ve_Degistirir()
    {
        Person("mudur", RoleType.Manager, _a);
        Person("eski", RoleType.Manager, _a);
        Passive("eski");
        _cu.CurrentUserId = _id["mudur"];
        foreach (var request in new object[] { new GetDailyWorkQuery(), new UpdateDailyWorkCommand(true) })
            await Assert.ThrowsAsync<ForbiddenAccessException>(() => new AccessPolicy(_db, _cu).CheckAsync(request, default));

        _cu.CurrentUserId = _id["sahip"];
        await new AccessPolicy(_db, _cu).CheckAsync(new UpdateDailyWorkCommand(true), default);
        var handler = new DailyWorkHandlers(_db, _cu);
        var dto = await handler.Handle(new GetDailyWorkQuery(), default);
        Assert.False(dto.RunsDailyWork);
        Assert.Equal([("A", "mudur"), ("B", "")], dto.Branches.Select(b => (b.Name, string.Join(",", b.Managers))));
        await handler.Handle(new UpdateDailyWorkCommand(true), default);
        Assert.True((await handler.Handle(new GetDailyWorkQuery(), default)).RunsDailyWork);
    }
}
