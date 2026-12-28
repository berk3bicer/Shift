using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services.Overtime;
using Shift.Application.Features.Positions.Update;
using Shift.Application.Features.Staff.ChangePosition;
using Shift.Application.Features.Staff.Reactivate;
using Shift.Application.Features.TimeClocks.Approve;
using Shift.Application.Features.TimeClocks.ClockIn;
using Shift.Application.Features.TimeClocks.ClockOut;
using Shift.Domain.Entities;
using Shift.Infrastructure.Authentication;
using Shift.Infrastructure.Persistence;
using ShiftEntity = Shift.Domain.Entities.Shift;

namespace Shift.Tests;

// Puantaj toleransı + yönetici onayı + dönen QR + pozisyon/personel yönetimi.
public class ClockToleranceTests
{
    private static readonly DateTime Start = new(2026, 6, 1, 9, 0, 0, DateTimeKind.Utc);
    private static readonly DateTime End = Start.AddHours(8);

    // ── PaidTime saf hesap ──
    [Theory]
    [InlineData(10, 0, 9, 0, 17, 0)]    // 10 dk geç, tolerans 15 → 09:00'dan ücret
    [InlineData(15, 0, 9, 0, 17, 0)]    // tam sınır dahil
    [InlineData(16, 0, 9, 16, 17, 0)]   // sınırı aştı → gerçek giriş
    [InlineData(10, 10, 9, 0, 17, 0)]   // erken çıkış 10 dk → vardiya sonuna tamamla
    [InlineData(0, 20, 9, 0, 16, 40)]   // erken çıkış 20 dk > tolerans → gerçek çıkış
    public void PaidTime_Tolerans(int lateMin, int earlyMin, int inH, int inM, int outH, int outM)
    {
        var checkIn = Start.AddMinutes(lateMin);
        var checkOut = End.AddMinutes(-earlyMin);
        var (pi, po) = PaidTime.Compute(checkIn, checkOut, Start, End, 15, 15, false, false);
        Assert.Equal(new DateTime(2026, 6, 1, inH, inM, 0, DateTimeKind.Utc), pi);
        Assert.Equal(new DateTime(2026, 6, 1, outH, outM, 0, DateTimeKind.Utc), po);
    }

    [Fact]
    public void PaidTime_Onayli_Gec_Tolerans_Asilsa_Da_Kesinti_Yok()
    {
        var (pi, _) = PaidTime.Compute(Start.AddMinutes(50), End, Start, End, 5, 5, true, false);
        Assert.Equal(Start, pi);
    }

    [Fact]
    public void PaidTime_Vardiya_Yoksa_Gercek_Saat()
    {
        var (pi, po) = PaidTime.Compute(Start.AddMinutes(3), End, null, null, 15, 15, true, true);
        Assert.Equal(Start.AddMinutes(3), pi);
        Assert.Equal(End, po);
    }

    // ── Bordroya yansıma (calculator) ──
    private static async Task<(ShiftDbContext db, Guid tenantId, Guid staffId, Guid branchId, Guid shiftId)> SetupAsync(
        int lateGrace, int earlyGrace, decimal? rate = 100m)
    {
        var tenantId = Guid.NewGuid();
        var db = new ShiftDbContext(
            new DbContextOptionsBuilder<ShiftDbContext>().UseInMemoryDatabase(Guid.NewGuid().ToString()).Options,
            new FakeTenantProvider { CurrentTenantId = tenantId });
        var branch = new Branch { TenantId = tenantId, Name = "S" };
        var pos = new Position { TenantId = tenantId, Name = "Barista", HourlyRate = rate };
        var staff = new User { TenantId = tenantId, FullName = "P", Email = "p@x.com", PasswordHash = "x", PositionId = pos.Id };
        db.Branches.Add(branch); db.Positions.Add(pos); db.Users.Add(staff);
        db.OvertimeSettings.Add(new OvertimeSettings { TenantId = tenantId, LateGraceMinutes = lateGrace, EarlyLeaveGraceMinutes = earlyGrace });
        var shift = new ShiftEntity { TenantId = tenantId, BranchId = branch.Id, PositionId = pos.Id, UserId = staff.Id, StartTime = Start, EndTime = End, Status = ShiftStatus.Published };
        db.Shifts.Add(shift);
        await db.SaveChangesAsync();
        return (db, tenantId, staff.Id, branch.Id, shift.Id);
    }

    private static async Task<TimeClock> AddClockAsync(ShiftDbContext db, Guid tenantId, Guid staffId, Guid branchId, Guid shiftId,
        int lateMin, int earlyMin, bool lateApproved = false)
    {
        var tc = new TimeClock
        {
            TenantId = tenantId, UserId = staffId, BranchId = branchId, ShiftId = shiftId,
            CheckInTime = Start.AddMinutes(lateMin), CheckOutTime = End.AddMinutes(-earlyMin),
            Method = ClockMethod.QR, LateApproved = lateApproved
        };
        db.TimeClocks.Add(tc);
        await db.SaveChangesAsync();
        return tc;
    }

    [Fact]
    public async Task Calculator_15dk_Gec_Tolerans_Icindeyse_Tam_8_Saat_Ucretlenir()
    {
        var (db, t, u, b, s) = await SetupAsync(15, 15);
        await AddClockAsync(db, t, u, b, s, lateMin: 15, earlyMin: 0);
        var r = await new OvertimeCalculator(db).CalculateForUserAsync(u, new(2026, 6, 1), new(2026, 6, 7), CancellationToken.None);
        Assert.Equal(8m, r.TotalHours);
        Assert.Equal(800m, r.GrossAmount);
    }

    [Fact]
    public async Task Calculator_Tolerans_Asilirsa_Gercek_Saat()
    {
        var (db, t, u, b, s) = await SetupAsync(15, 15);
        await AddClockAsync(db, t, u, b, s, lateMin: 30, earlyMin: 0);
        var r = await new OvertimeCalculator(db).CalculateForUserAsync(u, new(2026, 6, 1), new(2026, 6, 7), CancellationToken.None);
        Assert.Equal(7.5m, r.TotalHours);
    }

    [Fact]
    public async Task Calculator_Sifir_Tolerans_Her_Dakika_Sayilir()
    {
        var (db, t, u, b, s) = await SetupAsync(0, 0);
        await AddClockAsync(db, t, u, b, s, lateMin: 6, earlyMin: 0);
        var r = await new OvertimeCalculator(db).CalculateForUserAsync(u, new(2026, 6, 1), new(2026, 6, 7), CancellationToken.None);
        Assert.Equal(7.9m, r.TotalHours);
    }

    [Fact]
    public async Task Yonetici_Onayi_Kesintiyi_Kaldirir_Ve_Donemde_Kilit_Varsa_Reddeder()
    {
        var (db, t, u, b, s) = await SetupAsync(5, 5);
        var tc = await AddClockAsync(db, t, u, b, s, lateMin: 45, earlyMin: 0);
        var mgr = new FakeCurrentUserProvider { CurrentUserId = Guid.NewGuid() };
        var handler = new ApproveTimeClockHandler(db, mgr);

        await handler.Handle(new ApproveTimeClockCommand(tc.Id, true, false), CancellationToken.None);
        var r = await new OvertimeCalculator(db).CalculateForUserAsync(u, new(2026, 6, 1), new(2026, 6, 7), CancellationToken.None);
        Assert.Equal(8m, r.TotalHours);

        db.OvertimeRecords.Add(new OvertimeRecord { TenantId = t, UserId = u, PeriodStart = new(2026, 6, 1), PeriodEnd = new(2026, 6, 30), IsLocked = true });
        await db.SaveChangesAsync();
        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            handler.Handle(new ApproveTimeClockCommand(tc.Id, false, false), CancellationToken.None));
    }

    // ── ClockIn tolerans ayarını kullanır + ShiftId bağlar ──
    [Fact]
    public async Task ClockIn_Ayardaki_Tolerans_Icindeyse_Gec_Degil_Ve_Vardiyaya_Baglanir()
    {
        var (db, t, u, b, _) = await SetupAsync(15, 15);
        var now = Shift.Application.Common.Services.BusinessTime.Now();
        db.Shifts.RemoveRange(db.Shifts);
        var shift = new ShiftEntity { TenantId = t, BranchId = b, PositionId = (await db.Positions.FirstAsync()).Id, UserId = u, StartTime = now.AddMinutes(-10), EndTime = now.AddHours(8), Status = ShiftStatus.Published };
        db.Shifts.Add(shift);
        await db.SaveChangesAsync();

        var h = new ClockInHandler(db, new FakeCurrentUserProvider { CurrentUserId = u }, new FakeClockQrService());
        var res = await h.Handle(new ClockInCommand(b, ClockMethod.QR, "ok"), CancellationToken.None);

        Assert.False(res.IsLate);                      // 10 dk < 15 dk tolerans
        Assert.Equal(shift.Id, (await db.TimeClocks.FirstAsync()).ShiftId);
    }

    // ── QR kuralları ──
    [Fact]
    public async Task QrZorunluysa_Manuel_Giris_Ve_Cikis_Reddedilir_Gecerli_Token_Kabul()
    {
        var (db, _, u, b, _) = await SetupAsync(5, 5);
        (await db.OvertimeSettings.FirstAsync()).RequireQrClock = true;
        await db.SaveChangesAsync();
        var cu = new FakeCurrentUserProvider { CurrentUserId = u };
        var inH = new ClockInHandler(db, cu, new FakeClockQrService());

        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            inH.Handle(new ClockInCommand(b, ClockMethod.Manual), CancellationToken.None));
        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            inH.Handle(new ClockInCommand(b, ClockMethod.QR, "bayat"), CancellationToken.None));

        await inH.Handle(new ClockInCommand(b, ClockMethod.QR, "ok"), CancellationToken.None);

        var outH = new ClockOutHandler(db, cu, new FakeClockQrService());
        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            outH.Handle(new ClockOutCommand(), CancellationToken.None));
        await outH.Handle(new ClockOutCommand("ok"), CancellationToken.None);
        Assert.NotNull((await db.TimeClocks.FirstAsync()).CheckOutTime);
    }

    private sealed class FixedClock(DateTimeOffset now) : TimeProvider
    {
        public DateTimeOffset Now { get; set; } = now;
        public override DateTimeOffset GetUtcNow() => Now;
    }

    [Fact]
    public void QrServisi_10sn_Doner_Onceki_Iki_Dilim_Gecer_Eskisi_Gecmez_Baska_Sube_Gecmez()
    {
        var cfg = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?> { ["Jwt:Key"] = "test-anahtar-en-az-32-karakter-uzunlugunda-xx" }).Build();
        var clock = new FixedClock(new DateTimeOffset(2026, 6, 1, 9, 0, 5, TimeSpan.Zero));
        var svc = new ClockQrService(cfg, clock);
        var (branch, manager) = (Guid.NewGuid(), Guid.NewGuid());

        var first = svc.Issue(branch, manager);
        Assert.Equal(new ClockQrSource(manager), svc.Read(branch, first.Token)); // kodu açan kişi okunur
        var screen = svc.Issue(branch, null);
        Assert.Equal(new ClockQrSource(null), svc.Read(branch, screen.Token));   // şube ekranı

        clock.Now = clock.Now.AddSeconds(10);                      // bir dilim sonra
        var second = svc.Issue(branch, manager);
        Assert.NotEqual(first.Token, second.Token);                // kod değişti
        Assert.NotNull(svc.Read(branch, first.Token));             // okutma sırasında yenilenmiş → hâlâ geçer

        clock.Now = clock.Now.AddSeconds(10);                      // iki dilim sonra
        Assert.NotNull(svc.Read(branch, first.Token));             // sayfa yavaş açıldı → hâlâ geçer

        clock.Now = clock.Now.AddSeconds(10);                      // üç dilim sonra
        Assert.Null(svc.Read(branch, first.Token));                // artık geçmez
        Assert.Null(svc.Read(Guid.NewGuid(), second.Token));       // başka şube
        Assert.Null(svc.Read(branch, second.Token + "x"));         // kurcalanmış
        Assert.Null(svc.Read(branch, null));
        // Panel kodu şube ekranınınmış gibi gösterilemez.
        var parts = second.Token.Split('.');
        Assert.Null(svc.Read(branch, $"{parts[0]}.e.{parts[2]}"));
    }

    // ── Pozisyon / personel yönetimi ──
    [Fact]
    public async Task Personelin_Pozisyonu_Degisir_Pasif_Pozisyona_Atanamaz()
    {
        var (db, t, u, _, _) = await SetupAsync(5, 5);
        var kasiyer = new Position { TenantId = t, Name = "Kasiyer", HourlyRate = 120 };
        var eski = new Position { TenantId = t, Name = "Eski", IsActive = false };
        db.Positions.AddRange(kasiyer, eski);
        await db.SaveChangesAsync();
        var h = new ChangeStaffPositionHandler(db);

        await h.Handle(new ChangeStaffPositionCommand(u, kasiyer.Id), CancellationToken.None);
        Assert.Equal(kasiyer.Id, (await db.Users.FirstAsync()).PositionId);
        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            h.Handle(new ChangeStaffPositionCommand(u, eski.Id), CancellationToken.None));
        await h.Handle(new ChangeStaffPositionCommand(u, null), CancellationToken.None);
        Assert.Null((await db.Users.FirstAsync()).PositionId);
    }

    [Fact]
    public async Task Pozisyon_Duzenlenir_Aktif_Personeli_Varken_Kaldirilamaz()
    {
        var (db, _, _, _, _) = await SetupAsync(5, 5);
        var pos = await db.Positions.FirstAsync();
        var h = new UpdatePositionHandler(db);

        await h.Handle(new UpdatePositionCommand(pos.Id, "Kıdemli Barista", "#955251", 150m, true), CancellationToken.None);
        Assert.Equal(150m, (await db.Positions.FirstAsync()).HourlyRate);

        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            h.Handle(new UpdatePositionCommand(pos.Id, "Kıdemli Barista", null, 150m, false), CancellationToken.None));
    }

    [Fact]
    public async Task Pasif_Personel_Yeniden_Acilir_Ama_Davet_Bekleyen_Acilamaz()
    {
        var (db, t, _, _, _) = await SetupAsync(5, 5);
        var left = new User { TenantId = t, FullName = "Ayrıldı", Email = "a@x.com", PasswordHash = "hash", IsActive = false };
        var invited = new User { TenantId = t, FullName = "Davetli", Email = "d@x.com", PasswordHash = "", IsActive = false };
        db.Users.AddRange(left, invited);
        await db.SaveChangesAsync();
        var h = new ReactivateStaffHandler(db);

        await h.Handle(new ReactivateStaffCommand(left.Id), CancellationToken.None);
        Assert.True((await db.Users.FirstAsync(x => x.Id == left.Id)).IsActive);
        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            h.Handle(new ReactivateStaffCommand(invited.Id), CancellationToken.None));
    }
}
