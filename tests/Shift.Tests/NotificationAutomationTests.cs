using Microsoft.EntityFrameworkCore;
using Shift.Application.Features.Shifts.Delete;
using Shift.Application.Features.Shifts.Update;
using Shift.Application.Features.TimeClocks.Correct;
using Shift.Domain.Entities;
using Shift.Infrastructure.Background;
using Shift.Infrastructure.Persistence;

namespace Shift.Tests;

// Zamana bağlı otomatik bildirimler (ReminderSweep) + olay bildirimleri.
public class NotificationAutomationTests
{
    private static readonly DateTime Now = new(2026, 6, 1, 12, 0, 0, DateTimeKind.Utc);

    private record Ctx(ShiftDbContext Db, Guid Tenant, Guid Staff, Guid Manager, Guid Branch, Guid Position);

    private static async Task<Ctx> SetupAsync()
    {
        var t = Guid.NewGuid();
        var db = new ShiftDbContext(
            new DbContextOptionsBuilder<ShiftDbContext>().UseInMemoryDatabase(Guid.NewGuid().ToString()).Options,
            new FakeTenantProvider { CurrentTenantId = t });
        var branch = new Branch { TenantId = t, Name = "B" };
        var pos = new Position { TenantId = t, Name = "P" };
        var staff = new User { TenantId = t, FullName = "Personel", Email = "s@x.com", PasswordHash = "x", PositionId = pos.Id };
        var mgr = new User { TenantId = t, FullName = "Mudur", Email = "m@x.com", PasswordHash = "x" };
        var role = new Role { Type = RoleType.Manager, Name = "Manager" };
        db.AddRange(branch, pos, staff, mgr, role);
        db.UserRoles.Add(new UserRole { TenantId = t, UserId = mgr.Id, RoleId = role.Id });
        db.UserBranches.Add(new UserBranch { TenantId = t, UserId = mgr.Id, BranchId = branch.Id });
        await db.SaveChangesAsync();
        return new Ctx(db, t, staff.Id, mgr.Id, branch.Id, pos.Id);
    }

    private static Shift.Domain.Entities.Shift MakeShift(Ctx c, DateTime start, DateTime end, bool published = true)
        => new() { TenantId = c.Tenant, UserId = c.Staff, BranchId = c.Branch, PositionId = c.Position,
                   StartTime = start, EndTime = end, Status = published ? ShiftStatus.Published : ShiftStatus.Draft };

    private static Task<int> CountAsync(Ctx c, NotificationType type, Guid? user = null)
        => c.Db.Notifications.IgnoreQueryFilters().CountAsync(n => n.Type == type && (user == null || n.UserId == user));

    [Fact]
    public async Task Hatirlatma_Bir_Saat_Kala_Bir_Kez_Gonderilir()
    {
        var c = await SetupAsync();
        c.Db.Shifts.Add(MakeShift(c, Now.AddMinutes(45), Now.AddHours(8)));
        c.Db.Shifts.Add(MakeShift(c, Now.AddHours(3), Now.AddHours(9)));       // henüz erken
        c.Db.Shifts.Add(MakeShift(c, Now.AddMinutes(30), Now.AddHours(8), published: false)); // taslak
        await c.Db.SaveChangesAsync();

        await ReminderSweep.RunAsync(c.Db, Now, CancellationToken.None);
        await ReminderSweep.RunAsync(c.Db, Now.AddMinutes(1), CancellationToken.None);
        Assert.Equal(1, await CountAsync(c, NotificationType.ShiftReminder, c.Staff));
    }

    [Fact]
    public async Task Gelmeyen_Yoneticiye_Bildirilir_Girisi_Olan_Ya_Da_Izinli_Bildirilmez()
    {
        var c = await SetupAsync();
        c.Db.Shifts.Add(MakeShift(c, Now.AddMinutes(-20), Now.AddHours(6)));
        await c.Db.SaveChangesAsync();
        await ReminderSweep.RunAsync(c.Db, Now, CancellationToken.None);
        Assert.Equal(1, await CountAsync(c, NotificationType.NoShow, c.Manager));

        // Giriş yapmış personel
        var c2 = await SetupAsync();
        c2.Db.Shifts.Add(MakeShift(c2, Now.AddMinutes(-20), Now.AddHours(6)));
        c2.Db.TimeClocks.Add(new TimeClock { TenantId = c2.Tenant, UserId = c2.Staff, BranchId = c2.Branch, CheckInTime = Now.AddMinutes(-5), Method = ClockMethod.QR });
        await c2.Db.SaveChangesAsync();
        await ReminderSweep.RunAsync(c2.Db, Now, CancellationToken.None);
        Assert.Equal(0, await CountAsync(c2, NotificationType.NoShow));

        // Onaylı izinli personel
        var c3 = await SetupAsync();
        c3.Db.Shifts.Add(MakeShift(c3, Now.AddMinutes(-20), Now.AddHours(6)));
        c3.Db.TimeOffRequests.Add(new TimeOffRequest { TenantId = c3.Tenant, UserId = c3.Staff, StartDate = new(2026, 6, 1), EndDate = new(2026, 6, 2), Status = TimeOffStatus.Approved });
        await c3.Db.SaveChangesAsync();
        await ReminderSweep.RunAsync(c3.Db, Now, CancellationToken.None);
        Assert.Equal(0, await CountAsync(c3, NotificationType.NoShow));
    }

    [Fact]
    public async Task Unutulan_Cikis_Personele_Ve_Yoneticiye_Bir_Kez_Bildirilir()
    {
        var c = await SetupAsync();
        var s = MakeShift(c, Now.AddHours(-9), Now.AddMinutes(-40));
        c.Db.Shifts.Add(s);
        c.Db.TimeClocks.Add(new TimeClock { TenantId = c.Tenant, UserId = c.Staff, BranchId = c.Branch, ShiftId = s.Id, CheckInTime = Now.AddHours(-9), Method = ClockMethod.QR });
        await c.Db.SaveChangesAsync();

        await ReminderSweep.RunAsync(c.Db, Now, CancellationToken.None);
        await ReminderSweep.RunAsync(c.Db, Now.AddMinutes(5), CancellationToken.None);
        Assert.Equal(1, await CountAsync(c, NotificationType.ForgotClockOut, c.Staff));
        Assert.Equal(1, await CountAsync(c, NotificationType.ForgotClockOut, c.Manager));
    }

    [Fact]
    public async Task Vardiya_Guncellenince_Ve_Silinince_Personele_Bildirim_Gider()
    {
        var c = await SetupAsync();
        var s = MakeShift(c, Now.AddDays(1), Now.AddDays(1).AddHours(8));
        c.Db.Shifts.Add(s);
        await c.Db.SaveChangesAsync();

        var upd = new UpdateShiftHandler(c.Db, new Shift.Application.Common.Services.ShiftRuleChecker(c.Db));
        await upd.Handle(new UpdateShiftCommand(s.Id, c.Position, c.Staff, s.StartTime.AddHours(1), s.EndTime.AddHours(1), null), CancellationToken.None);
        Assert.Equal(1, await CountAsync(c, NotificationType.ShiftChanged, c.Staff));

        await new DeleteShiftHandler(c.Db).Handle(new DeleteShiftCommand(s.Id), CancellationToken.None);
        Assert.Equal(1, await CountAsync(c, NotificationType.ShiftCancelled, c.Staff));
    }

    [Fact]
    public async Task Puantaj_Duzeltilince_Personele_Bildirim_Gider()
    {
        var c = await SetupAsync();
        var tc = new TimeClock { TenantId = c.Tenant, UserId = c.Staff, BranchId = c.Branch, CheckInTime = Now.AddHours(-9), CheckOutTime = Now.AddHours(-1), Method = ClockMethod.Manual };
        c.Db.TimeClocks.Add(tc);
        await c.Db.SaveChangesAsync();
        await new CorrectTimeClockHandler(c.Db, new FakeCurrentUserProvider { CurrentUserId = c.Manager })
            .Handle(new CorrectTimeClockCommand(tc.Id, tc.CheckInTime, tc.CheckOutTime!.Value.AddMinutes(10), "Saat farkı"), CancellationToken.None);
        Assert.Equal(1, await CountAsync(c, NotificationType.ClockCorrected, c.Staff));
    }
}
