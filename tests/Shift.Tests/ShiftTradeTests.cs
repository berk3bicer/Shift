using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Exceptions;
using Shift.Application.Common.Services;
using Shift.Application.Features.ShiftTrades;
using Shift.Application.Features.Shifts.CopyWeek;
using Shift.Domain.Entities;
using Shift.Infrastructure.Persistence;
using ShiftEntity = Shift.Domain.Entities.Shift;

namespace Shift.Tests;

public class ShiftTradeTests
{
    // Gelecekte bir Pazartesi (BusinessTime'a göre) — takas yalnız başlamamış vardiyalar için.
    private static DateTime NextMonday()
    {
        var d = BusinessTime.Now().Date.AddDays(7);
        while (d.DayOfWeek != DayOfWeek.Monday) d = d.AddDays(1);
        return DateTime.SpecifyKind(d, DateTimeKind.Utc);
    }

    private record Ctx(ShiftDbContext Db, Guid Tenant, Guid A, Guid B, Guid Mgr, Guid Branch, Guid Pos, FakeCurrentUserProvider Cu)
    {
        public ShiftTradeHandlers H => new(Db, Cu);
        public Ctx As(Guid user) { Cu.CurrentUserId = user; return this; }
    }

    private static async Task<Ctx> SetupAsync()
    {
        var t = Guid.NewGuid();
        var db = new ShiftDbContext(
            new DbContextOptionsBuilder<ShiftDbContext>().UseInMemoryDatabase(Guid.NewGuid().ToString()).Options,
            new FakeTenantProvider { CurrentTenantId = t });
        var branch = new Branch { TenantId = t, Name = "B" };
        var pos = new Position { TenantId = t, Name = "P" };
        User U(string n) => new() { TenantId = t, FullName = n, Email = n + "@x.com", PasswordHash = "x", PositionId = pos.Id, IsActive = true };
        var a = U("Ayse"); var b = U("Burak"); var m = U("Mudur");
        var role = new Role { Type = RoleType.Manager, Name = "Manager" };
        db.AddRange(branch, pos, a, b, m, role);
        db.UserBranches.AddRange(
            new UserBranch { TenantId = t, UserId = a.Id, BranchId = branch.Id },
            new UserBranch { TenantId = t, UserId = b.Id, BranchId = branch.Id },
            new UserBranch { TenantId = t, UserId = m.Id, BranchId = branch.Id });
        db.UserRoles.Add(new UserRole { TenantId = t, UserId = m.Id, RoleId = role.Id });
        await db.SaveChangesAsync();
        return new Ctx(db, t, a.Id, b.Id, m.Id, branch.Id, pos.Id, new FakeCurrentUserProvider());
    }

    private static ShiftEntity Sh(Ctx c, Guid user, DateTime start, int hours = 8, ShiftStatus st = ShiftStatus.Published)
        => new() { TenantId = c.Tenant, UserId = user, BranchId = c.Branch, PositionId = c.Pos, StartTime = start, EndTime = start.AddHours(hours), Status = st };

    private static CreateShiftTradeCommand Single(Guid target, Guid mine, Guid? theirs = null)
        => new(target, 0, mine, theirs, null, null);

    [Fact]
    public async Task Tek_Vardiya_Takasi_Kabul_Ve_Yonetici_Onayindan_Sonra_Gerceklesir()
    {
        var c = await SetupAsync();
        var mon = NextMonday();
        var s1 = Sh(c, c.A, mon.AddHours(9)); var s2 = Sh(c, c.B, mon.AddDays(1).AddHours(9));
        c.Db.Shifts.AddRange(s1, s2); await c.Db.SaveChangesAsync();

        var id = await c.As(c.A).H.Handle(Single(c.B, s1.Id, s2.Id), default);
        // Karşı personel kabul etmeden yönetici karar veremez.
        await Assert.ThrowsAsync<InvalidOperationException>(() => c.As(c.Mgr).H.Handle(new DecideShiftTradeCommand(id, true), default));

        await c.As(c.B).H.Handle(new RespondShiftTradeCommand(id, true), default);
        Assert.Equal(1, await c.Db.Notifications.CountAsync(n => n.UserId == c.Mgr && n.Type == NotificationType.TradeNeedsApproval));
        // Onaya kadar vardiyalar yerinde.
        Assert.Equal(c.A, (await c.Db.Shifts.FindAsync(s1.Id))!.UserId);

        await c.As(c.Mgr).H.Handle(new DecideShiftTradeCommand(id, true), default);
        Assert.Equal(c.B, (await c.Db.Shifts.FindAsync(s1.Id))!.UserId);
        Assert.Equal(c.A, (await c.Db.Shifts.FindAsync(s2.Id))!.UserId);
        Assert.Equal(2, await c.Db.Notifications.CountAsync(n => n.Type == NotificationType.TradeApproved));
    }

    [Fact]
    public async Task Devir_Karsi_Vardiya_Olmadan_Calisir_Red_Vardiyayi_Degistirmez()
    {
        var c = await SetupAsync();
        var s1 = Sh(c, c.A, NextMonday().AddHours(9));
        c.Db.Shifts.Add(s1); await c.Db.SaveChangesAsync();

        var id = await c.As(c.A).H.Handle(Single(c.B, s1.Id), default);
        await c.As(c.B).H.Handle(new RespondShiftTradeCommand(id, true), default);
        await c.As(c.Mgr).H.Handle(new DecideShiftTradeCommand(id, false), default);
        Assert.Equal(c.A, (await c.Db.Shifts.FindAsync(s1.Id))!.UserId);
        Assert.Equal(TradeStatus.Rejected, (await c.Db.ShiftTrades.FirstAsync()).Status);

        var id2 = await c.As(c.A).H.Handle(Single(c.B, s1.Id), default);
        await c.As(c.B).H.Handle(new RespondShiftTradeCommand(id2, true), default);
        await c.As(c.Mgr).H.Handle(new DecideShiftTradeCommand(id2, true), default);
        Assert.Equal(c.B, (await c.Db.Shifts.FindAsync(s1.Id))!.UserId);
    }

    [Fact]
    public async Task Yetki_Kurallari_Baskasinin_Vardiyasi_Taraf_Olmayan_Yanit_Kendi_Takasini_Onaylama()
    {
        var c = await SetupAsync();
        var s1 = Sh(c, c.A, NextMonday().AddHours(9));
        var sm = Sh(c, c.Mgr, NextMonday().AddDays(2).AddHours(9));
        c.Db.Shifts.AddRange(s1, sm); await c.Db.SaveChangesAsync();

        // Başkasının vardiyasını takasa koyamaz.
        await Assert.ThrowsAsync<InvalidOperationException>(() => c.As(c.B).H.Handle(Single(c.A, s1.Id), default));
        // Kendiyle takas olmaz.
        await Assert.ThrowsAsync<InvalidOperationException>(() => c.As(c.A).H.Handle(Single(c.A, s1.Id), default));

        var id = await c.As(c.A).H.Handle(Single(c.B, s1.Id), default);
        // Aynı vardiya için ikinci talep açılamaz.
        await Assert.ThrowsAsync<InvalidOperationException>(() => c.As(c.A).H.Handle(Single(c.B, s1.Id), default));
        // Taraf olmayan yanıt veremez.
        await Assert.ThrowsAsync<ForbiddenAccessException>(() => c.As(c.Mgr).H.Handle(new RespondShiftTradeCommand(id, true), default));
        // Talep eden vazgeçebilir.
        await c.As(c.A).H.Handle(new CancelShiftTradeCommand(id), default);
        Assert.Equal(TradeStatus.Cancelled, (await c.Db.ShiftTrades.FirstAsync()).Status);

        // Yönetici kendisi taraf olduğu takası onaylayamaz.
        var id2 = await c.As(c.Mgr).H.Handle(Single(c.B, sm.Id), default);
        await c.As(c.B).H.Handle(new RespondShiftTradeCommand(id2, true), default);
        await Assert.ThrowsAsync<ForbiddenAccessException>(() => c.As(c.Mgr).H.Handle(new DecideShiftTradeCommand(id2, true), default));
    }

    [Fact]
    public async Task Cakisma_Ve_Izin_Takasi_Engeller()
    {
        var c = await SetupAsync();
        var mon = NextMonday();
        var s1 = Sh(c, c.A, mon.AddHours(9));                 // A: 09-17
        var clash = Sh(c, c.B, mon.AddHours(12));             // B: 12-20 (çakışır)
        c.Db.Shifts.AddRange(s1, clash); await c.Db.SaveChangesAsync();
        await Assert.ThrowsAsync<InvalidOperationException>(() => c.As(c.A).H.Handle(Single(c.B, s1.Id), default));

        // Karşılıklı takasta çakışma kalkar (B'nin 12-20'si A'ya, A'nın 09-17'si B'ye).
        var id = await c.As(c.A).H.Handle(Single(c.B, s1.Id, clash.Id), default);
        Assert.NotEqual(Guid.Empty, id);

        // İzinli personele vardiya verilemez.
        var c2 = await SetupAsync();
        var s = Sh(c2, c2.A, NextMonday().AddHours(9));
        c2.Db.Shifts.Add(s);
        c2.Db.TimeOffRequests.Add(new TimeOffRequest { TenantId = c2.Tenant, UserId = c2.B, StartDate = DateOnly.FromDateTime(s.StartTime), EndDate = DateOnly.FromDateTime(s.StartTime), Status = TimeOffStatus.Approved });
        await c2.Db.SaveChangesAsync();
        var ex = await Assert.ThrowsAsync<InvalidOperationException>(() => c2.As(c2.A).H.Handle(Single(c2.B, s.Id), default));
        Assert.Contains("izinli", ex.Message);
    }

    [Fact]
    public async Task Havuza_Biraktigi_Vardiya_Ve_Ertesi_Gunku_Izin_De_Takasi_Engeller()
    {
        var c = await SetupAsync();
        var mon = NextMonday();
        var s1 = Sh(c, c.A, mon.AddHours(9));
        c.Db.Shifts.AddRange(s1, Sh(c, c.B, mon.AddHours(12), st: ShiftStatus.UpForGrabs));   // kimse almadı, hâlâ B'nin
        var night = Sh(c, c.A, mon.AddDays(2).AddHours(20));                                  // Çarşamba 20 – Perşembe 04
        c.Db.Shifts.Add(night);
        var thursday = DateOnly.FromDateTime(mon.AddDays(3));
        c.Db.TimeOffRequests.Add(new TimeOffRequest { TenantId = c.Tenant, UserId = c.B, StartDate = thursday, EndDate = thursday, Status = TimeOffStatus.Approved });
        await c.Db.SaveChangesAsync();

        var clash = await Assert.ThrowsAsync<InvalidOperationException>(() => c.As(c.A).H.Handle(Single(c.B, s1.Id), default));
        Assert.Contains("çakışıyor", clash.Message);
        var leave = await Assert.ThrowsAsync<InvalidOperationException>(() => c.As(c.A).H.Handle(Single(c.B, night.Id), default));
        Assert.Contains("izinli", leave.Message);
    }

    [Fact]
    public async Task Hafta_Takasi_Tum_Vardiyalari_Yer_Degistirir_Gecmis_Haftalar_Takas_Edilmez()
    {
        var c = await SetupAsync();
        var mon = NextMonday();
        var a1 = Sh(c, c.A, mon.AddHours(9)); var a2 = Sh(c, c.A, mon.AddDays(2).AddHours(9));
        var b1 = Sh(c, c.B, mon.AddDays(1).AddHours(9)); var b2 = Sh(c, c.B, mon.AddDays(3).AddHours(9));
        c.Db.Shifts.AddRange(a1, a2, b1, b2); await c.Db.SaveChangesAsync();

        var id = await c.As(c.A).H.Handle(new CreateShiftTradeCommand(c.B, 1, null, null, DateOnly.FromDateTime(mon), "Hafta değişimi"), default);
        await c.As(c.B).H.Handle(new RespondShiftTradeCommand(id, true), default);
        c.As(c.Mgr);
        var pending = await new ShiftTradeQueryHandlers(c.Db, c.Cu).Handle(new PendingShiftTradesQuery(), default);
        Assert.Equal(2, pending.Single().RequesterShifts.Count);
        Assert.Equal(2, pending.Single().TargetShifts.Count);

        await c.As(c.Mgr).H.Handle(new DecideShiftTradeCommand(id, true), default);
        Assert.All(new[] { a1, a2 }, s => Assert.Equal(c.B, c.Db.Shifts.Find(s.Id)!.UserId));
        Assert.All(new[] { b1, b2 }, s => Assert.Equal(c.A, c.Db.Shifts.Find(s.Id)!.UserId));

        // Geçmiş hafta: vardiya yok sayılır → hata.
        var past = mon.AddDays(-28);
        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            c.As(c.A).H.Handle(new CreateShiftTradeCommand(c.B, 1, null, null, DateOnly.FromDateTime(past), null), default));
    }

    [Fact]
    public async Task Hafta_Kopyalama_Taslak_Olusturur_Yinelenenleri_Ve_Cakismalari_Atlar()
    {
        var c = await SetupAsync();
        var mon = NextMonday();
        c.Db.Shifts.AddRange(Sh(c, c.A, mon.AddHours(9)), Sh(c, c.B, mon.AddDays(1).AddHours(9)));
        // Hedef haftada A'nın aynı saatte zaten vardiyası var → yinelenen atlanır.
        c.Db.Shifts.Add(Sh(c, c.A, mon.AddDays(7).AddHours(9)));
        await c.Db.SaveChangesAsync();

        var h = new CopyWeekHandler(c.Db, new ShiftRuleChecker(c.Db), c.As(c.Mgr).Cu);
        var r = await h.Handle(new CopyWeekCommand(c.Branch, DateOnly.FromDateTime(mon), DateOnly.FromDateTime(mon.AddDays(7))), default);
        Assert.Equal(1, r.Copied);
        Assert.Equal(1, r.Skipped);
        var copied = await c.Db.Shifts.Where(s => s.UserId == c.B && s.StartTime >= mon.AddDays(7)).ToListAsync();
        Assert.Single(copied);
        Assert.Equal(ShiftStatus.Draft, copied[0].Status);
        Assert.Equal(mon.AddDays(8).AddHours(9), copied[0].StartTime);
    }

    [Fact]
    public async Task Yonetici_Kendi_Puantajini_Onaylayamaz_Veya_Duzeltemez_Sahip_Yapabilir()
    {
        var c = await SetupAsync();
        var start = new DateTime(2026, 6, 1, 9, 0, 0, DateTimeKind.Utc);
        var tc = new TimeClock { TenantId = c.Tenant, UserId = c.Mgr, BranchId = c.Branch, CheckInTime = start, CheckOutTime = start.AddHours(8) };
        c.Db.TimeClocks.Add(tc); await c.Db.SaveChangesAsync();
        c.As(c.Mgr);

        await Assert.ThrowsAsync<ForbiddenAccessException>(() =>
            new Shift.Application.Features.TimeClocks.Approve.ApproveTimeClockHandler(c.Db, c.Cu)
                .Handle(new Shift.Application.Features.TimeClocks.Approve.ApproveTimeClockCommand(tc.Id, true, false, CanSelf: false), default));
        await Assert.ThrowsAsync<ForbiddenAccessException>(() =>
            new Shift.Application.Features.TimeClocks.Correct.CorrectTimeClockHandler(c.Db, c.Cu)
                .Handle(new Shift.Application.Features.TimeClocks.Correct.CorrectTimeClockCommand(tc.Id, start, start.AddHours(9), "x", CanSelf: false), default));
        await Assert.ThrowsAsync<ForbiddenAccessException>(() =>
            new Shift.Application.Features.Overtime.Approvals.SetOvertimeApprovalHandler(c.Db, c.Cu)
                .Handle(new Shift.Application.Features.Overtime.Approvals.SetOvertimeApprovalCommand(c.Mgr, DateOnly.FromDateTime(start), true, CanSelf: false), default));

        // Sahip (CanSelf=true) kendi kaydını onaylayabilir.
        await new Shift.Application.Features.TimeClocks.Approve.ApproveTimeClockHandler(c.Db, c.Cu)
            .Handle(new Shift.Application.Features.TimeClocks.Approve.ApproveTimeClockCommand(tc.Id, true, false, CanSelf: true), default);
    }
}
