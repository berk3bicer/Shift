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
        Assert.Equal($"{Now.AddMinutes(45):HH:mm}–{Now.AddHours(8):HH:mm} arası çalışıyorsun.",
            (await c.Db.Notifications.IgnoreQueryFilters().SingleAsync(n => n.Type == NotificationType.ShiftReminder)).Message);
    }

    [Fact]
    public async Task Tasinan_Ya_Da_Devredilen_Vardiya_Icin_Yeniden_Haber_Gider()
    {
        var c = await SetupAsync();
        var s = MakeShift(c, Now.AddMinutes(45), Now.AddHours(8));
        c.Db.Shifts.Add(s);
        await c.Db.SaveChangesAsync();
        await ReminderSweep.RunAsync(c.Db, Now, CancellationToken.None);

        // Yalnız bitişi değişen vardiya yeniden hatırlatılmaz.
        s.EndTime = s.EndTime.AddHours(1);
        await c.Db.SaveChangesAsync();
        await ReminderSweep.RunAsync(c.Db, Now, CancellationToken.None);
        Assert.Equal(1, await CountAsync(c, NotificationType.ShiftReminder, c.Staff));

        // Ertesi güne taşındı: günü gelince yeniden, yine bir kez.
        s.StartTime = s.StartTime.AddDays(1);
        s.EndTime = s.EndTime.AddDays(1);
        await c.Db.SaveChangesAsync();
        await ReminderSweep.RunAsync(c.Db, Now.AddDays(1), CancellationToken.None);
        await ReminderSweep.RunAsync(c.Db, Now.AddDays(1).AddMinutes(1), CancellationToken.None);
        Assert.Equal(2, await CountAsync(c, NotificationType.ShiftReminder, c.Staff));

        // Son anda başkasına verildi: yeni kişi de hatırlatmasını alır, gelmezse o da bildirilir.
        await ReminderSweep.RunAsync(c.Db, s.StartTime.AddMinutes(20), CancellationToken.None);
        Assert.Equal(1, await CountAsync(c, NotificationType.NoShow, c.Manager));
        var other = new User { TenantId = c.Tenant, FullName = "Yeni", Email = "y@x.com", PasswordHash = "x" };
        c.Db.Users.Add(other);
        s.UserId = other.Id;
        await c.Db.SaveChangesAsync();
        await ReminderSweep.RunAsync(c.Db, Now.AddDays(1).AddMinutes(2), CancellationToken.None);
        await ReminderSweep.RunAsync(c.Db, s.StartTime.AddMinutes(20), CancellationToken.None);
        Assert.Equal(1, await CountAsync(c, NotificationType.ShiftReminder, other.Id));
        Assert.Equal(2, await CountAsync(c, NotificationType.NoShow, c.Manager));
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

    // ── Plan yayını hatırlatması ── (Now = 1 Haziran 2026 Pazartesi; sonraki hafta 8 Haziran)

    private static async Task<Ctx> ActiveBranchAsync(int? days = null)
    {
        var c = await SetupAsync();
        c.Db.Tenants.Add(new Tenant { Id = c.Tenant, Name = "K", PaidUntil = DateTime.UtcNow.AddYears(1) });
        c.Db.Shifts.Add(MakeShift(c, Now.AddDays(-1).AddHours(-4), Now.AddDays(-1).AddHours(2)));   // çizelge kullanılıyor
        if (days is { } d) c.Db.OvertimeSettings.Add(new OvertimeSettings { TenantId = c.Tenant, PublishReminderDays = d });
        await c.Db.SaveChangesAsync();
        return c;
    }

    private static async Task<List<string>> RemindersAsync(Ctx c, params DateTime[] at)
    {
        foreach (var t in at) await ReminderSweep.RunAsync(c.Db, t, CancellationToken.None);
        return await c.Db.Notifications.IgnoreQueryFilters().Where(n => n.Type == NotificationType.PublishReminder)
            .Select(n => n.UserId == c.Manager ? n.Message : "yanlış kişi").ToListAsync();
    }

    [Fact]
    public async Task Yayinlanmayan_Hafta_Cuma_Gunu_Bir_Kez_Hatirlatilir()
    {
        var c = await ActiveBranchAsync();
        c.Db.Shifts.Add(MakeShift(c, Now.AddDays(8), Now.AddDays(8).AddHours(6), published: false));
        await c.Db.SaveChangesAsync();
        var friday = Now.AddDays(4);
        Assert.Empty(await RemindersAsync(c, Now, Now.AddDays(3), friday.AddHours(-3)));   // erken gün, erken saat
        Assert.Equal("B: 8 Haziran haftasının planı henüz yayınlanmadı. 1 taslak bekliyor.",
            Assert.Single(await RemindersAsync(c, friday, friday.AddMinutes(1), friday.AddDays(1), friday.AddDays(2))));
        Assert.Equal(2, (await RemindersAsync(c, friday.AddDays(7))).Count);              // ertesi hafta için yeniden
    }

    [Fact]
    public async Task Yayinlanmis_Hafta_Kullanilmayan_Sube_Ve_Kapali_Ayar_Hatirlatilmaz()
    {
        var friday = Now.AddDays(4);
        var c = await ActiveBranchAsync();
        c.Db.Shifts.Add(MakeShift(c, Now.AddDays(8), Now.AddDays(8).AddHours(6)));
        await c.Db.SaveChangesAsync();
        Assert.Empty(await RemindersAsync(c, friday));

        Assert.Empty(await RemindersAsync(await ActiveBranchAsync(0), friday));
        Assert.Empty(await RemindersAsync(await SetupAsync(), friday));                   // hiç vardiya yazmamış

        var expired = await ActiveBranchAsync();
        var tenant = (await expired.Db.Tenants.FindAsync(expired.Tenant))!;
        (tenant.PaidUntil, tenant.TrialEndsAt) = (null, DateTime.UtcNow.AddYears(-1));
        await expired.Db.SaveChangesAsync();
        Assert.Empty(await RemindersAsync(expired, friday));
    }

    [Theory]
    [InlineData(7, 0, "8 Haziran")]     // Pazartesi, bir hafta kala
    [InlineData(14, 0, "15 Haziran")]   // Pazartesi, iki hafta kala
    [InlineData(14, 2, "15 Haziran")]   // sunucu iki gün kapalıydı
    public async Task Hatirlatma_Gunu_Secilebilir(int days, int dayOffset, string week)
        => Assert.Contains(week, Assert.Single(await RemindersAsync(await ActiveBranchAsync(days), Now.AddDays(dayOffset))));
}
