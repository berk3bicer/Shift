using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Services;
using Shift.Application.Common.Services.Overtime;
using Shift.Application.Features.TimeClocks;
using Shift.Application.Features.TimeClocks.List;
using Shift.Domain.Entities;
using Shift.Infrastructure.Persistence;
using ShiftEntity = Shift.Domain.Entities.Shift;

namespace Shift.Tests;

// Bordro süresinin adımları: her adım tek bir sebep, toplam ham süre ile sayılan süreyi birbirine bağlar.
public class PaidStepsTests
{
    private static readonly DateOnly Day = new(2026, 11, 10);
    private readonly Guid _t = Guid.NewGuid();
    private readonly ShiftDbContext _db;
    private readonly FakeCurrentUserProvider _cu = new();
    private readonly Branch _branch;
    private readonly Guid _staff, _owner;

    public PaidStepsTests()
    {
        _db = new ShiftDbContext(new DbContextOptionsBuilder<ShiftDbContext>().UseInMemoryDatabase(Guid.NewGuid().ToString()).Options,
            new FakeTenantProvider { CurrentTenantId = _t });
        var tenant = new Tenant { Id = _t, Name = "Kafe" };
        _branch = new Branch { TenantId = _t, Tenant = tenant, Name = "Merkez" };
        var role = new Role { Type = RoleType.Owner, Name = "Owner" };
        var staffRole = new Role { Type = RoleType.Staff, Name = "Staff" };
        var owner = new User { TenantId = _t, FullName = "sahip", Email = "s@x.com", PasswordHash = "x", IsActive = true };
        var staff = new User { TenantId = _t, FullName = "elif", Email = "e@x.com", PasswordHash = "x", IsActive = true, HourlyRateOverride = 100 };
        _db.AddRange(tenant, _branch, role, staffRole, owner, staff);
        _db.Add(new UserRole { TenantId = _t, UserId = owner.Id, RoleId = role.Id });
        _db.Add(new UserRole { TenantId = _t, UserId = staff.Id, RoleId = staffRole.Id });
        _db.Add(new UserBranch { TenantId = _t, UserId = staff.Id, BranchId = _branch.Id });
        _db.SaveChanges();
        _owner = owner.Id;
        _staff = staff.Id;
        _cu.CurrentUserId = owner.Id;
    }

    private static DateTime At(DateOnly day, int h, int m) => day.ToDateTime(new TimeOnly(h, m), DateTimeKind.Utc);

    private ShiftEntity Plan(DateTime start, DateTime end)
    {
        var s = new ShiftEntity { TenantId = _t, BranchId = _branch.Id, PositionId = Guid.NewGuid(), UserId = _staff, StartTime = start, EndTime = end, Status = ShiftStatus.Published };
        _db.Add(s);
        return s;
    }

    private TimeClock Clock(DateTime checkIn, DateTime? checkOut, ShiftEntity? shift)
    {
        var t = new TimeClock { TenantId = _t, UserId = _staff, BranchId = _branch.Id, CheckInTime = checkIn, CheckOutTime = checkOut, ShiftId = shift?.Id, Method = ClockMethod.QR };
        _db.Add(t);
        return t;
    }

    private ClockBreak Break(TimeClock t, DateTime start, DateTime end, BreakDeduction deduction, int planned)
    {
        var b = new ClockBreak { TenantId = _t, TimeClockId = t.Id, UserId = _staff, StartTime = start, EndTime = end, TypeName = "Mola", PlannedMinutes = planned, Deduction = deduction };
        _db.Add(b);
        return b;
    }

    private async Task<List<TimeClockDto>> List()
    {
        await _db.SaveChangesAsync();
        return [.. await new ListTimeClocksHandler(_db, _cu).Handle(new(false, _branch.Id, null, null), default)];
    }

    // ── 14: geç çıkış, onay ve mola ──

    [Fact]
    public async Task Plan_Farki_Gec_Cikis_Onaysiz_Sayilmaz_Adimlar_Gorunur()
    {
        var shift = Plan(At(Day, 15, 0), At(Day.AddDays(0), 23, 30));
        var t = Clock(At(Day, 15, 2), At(Day.AddDays(1), 0, 8), shift);
        t.LateLeaveFrom = At(Day, 23, 30);   // planın bittiği an; onay bekliyor
        Break(t, At(Day, 19, 0), At(Day, 20, 0), BreakDeduction.All, 60);
        Break(t, At(Day, 17, 0), At(Day, 17, 9), BreakDeduction.None, 9);   // düşülmeyen mola
        var row = Assert.Single(await List());

        Assert.Equal(546d, row.WorkedMinutes);
        Assert.Equal(450d, row.PaidMinutes);
        Assert.Equal(60, row.BreakMinutes);
        Assert.Equal(new[] { (PaidStepKind.LateLeave, -38), (PaidStepKind.LateIn, 2), (PaidStepKind.Break, -60) },
            row.Steps.Select(s => (s.Kind, s.Minutes)));
    }

    [Fact]
    public async Task Geç_Cikis_Onaylaninca_Paid_488_Ve_Geç_Cikis_Adimi_Yok()
    {
        var shift = Plan(At(Day, 15, 0), At(Day, 23, 30));
        var t = Clock(At(Day, 15, 2), At(Day.AddDays(1), 0, 8), shift);
        t.LateLeaveFrom = At(Day, 23, 30);
        t.LateLeaveApproved = true;
        Break(t, At(Day, 19, 0), At(Day, 20, 0), BreakDeduction.All, 60);
        var row = Assert.Single(await List());

        Assert.Equal(488d, row.PaidMinutes);
        Assert.DoesNotContain(row.Steps, s => s.Kind == PaidStepKind.LateLeave);
    }

    // ── 16: aynı gün iki kayıt, otomatik mola ──

    [Fact]
    public async Task Ayni_Gun_Iki_Kayitta_Mola_Dagilir_Otomatik_Mola_Bir_Kez_Sayilir()
    {
        _db.Add(new OvertimeSettings { TenantId = _t, AutoBreakAfterHours = 6m, AutoBreakMinutes = 60 });
        var a = Clock(At(Day, 9, 0), At(Day, 13, 0), null);
        Break(a, At(Day, 10, 0), At(Day, 10, 20), BreakDeduction.All, 20);
        Clock(At(Day, 14, 0), At(Day, 19, 0), null);   // 5 saat, otomatik molayı taşır
        var rows = await List();

        Assert.Equal(2, rows.Count);
        Assert.Equal(-20, rows.SelectMany(r => r.Steps).Where(s => s.Kind == PaidStepKind.Break).Sum(s => s.Minutes));
        Assert.Equal(-40, rows.SelectMany(r => r.Steps).Where(s => s.Kind == PaidStepKind.AutoBreak).Sum(s => s.Minutes));
        Assert.Equal(480d, rows.Sum(r => r.PaidMinutes));
        Assert.Equal(540d, rows.Sum(r => r.WorkedMinutes));
    }

    // ── 17: ham ve sayılan eşit, adımlar birbirini götürür ──

    [Fact]
    public async Task Ham_Ve_Sayilan_Esit_Iken_Adimlar_Gorunur_Ve_Toplam_Sifir()
    {
        var shift = Plan(At(Day, 15, 0), At(Day, 23, 30));
        var t = Clock(At(Day, 15, 2), At(Day, 23, 30), shift);   // geç giriş tolerans içinde: +2
        Break(t, At(Day, 15, 30), At(Day, 15, 32), BreakDeduction.All, 2);   // 2 dk mola: −2
        var row = Assert.Single(await List());

        Assert.Equal(508d, row.WorkedMinutes);
        Assert.Equal(508d, row.PaidMinutes);
        Assert.Equal(new[] { (PaidStepKind.LateIn, 2), (PaidStepKind.Break, -2) }, row.Steps.Select(s => (s.Kind, s.Minutes)));
        Assert.Equal(0, row.Steps.Sum(s => s.Minutes));
    }

    // ── 15: rastgele durumlar, saf hesap ──

    [Fact]
    public void Rastgele_300_Durumda_Ham_Artı_Adimlar_Yuvarlanmis_Bordroyu_Verir()
    {
        static int Whole(double x) => (int)Math.Floor(x + 0.5);
        var rnd = new Random(20261230);
        for (var n = 0; n < 300; n++)
        {
            var day = new DateOnly(2026, 11, 1 + rnd.Next(28));
            var shiftStart = At(day, 8, 0).AddMinutes(rnd.Next(0, 120));
            var shiftEnd = shiftStart.AddMinutes(rnd.Next(240, 600));
            var checkIn = shiftStart.AddSeconds(rnd.Next(-900, 900));
            var checkOut = shiftEnd.AddSeconds(rnd.Next(-1200, 1800));
            if (checkOut <= checkIn.AddMinutes(1)) checkOut = checkIn.AddMinutes(30);
            var lateApproved = rnd.Next(2) == 0;
            var earlyApproved = rnd.Next(2) == 0;
            DateTime? paidUntil = rnd.Next(2) == 0 ? shiftEnd : null;
            var rules = new ClockPayRules(rnd.Next(0, 11), rnd.Next(0, 11), new[] { 0, 5, 15 }[rnd.Next(3)], 6m, 30);
            var noBreak = rules with { AutoBreakAfterHours = 0m };

            var (pi, po, _) = PaidTime.Net(checkIn, checkOut, shiftStart, shiftEnd, noBreak, lateApproved, earlyApproved, paidUntil);
            var span = (po - pi).TotalMinutes;
            var recorded = rnd.Next(2) == 0 ? 0 : Math.Min(rnd.Next(0, 40), (int)span);
            var breakMin = PaidTime.DailyBreaks([(_staff, pi, po, recorded)], rules)[0];
            var steps = PaidTime.Steps(checkIn, checkOut, shiftStart, shiftEnd, noBreak, lateApproved, earlyApproved, paidUntil,
                (pi, po), breakMin, recorded);
            var paid = PaidTime.PaidMinutes(pi, po, breakMin);

            Assert.True(Whole(checkOut.Subtract(checkIn).TotalMinutes) + steps.Sum(s => s.Minutes) == Whole(paid),
                $"durum {n}: worked={(checkOut - checkIn).TotalMinutes:F2} paid={paid:F2} steps={string.Join(",", steps.Select(s => $"{s.Kind}:{s.Minutes}"))}");
        }
    }
}
