using System.IO.Compression;
using System.Xml.Linq;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Authorization;
using Shift.Application.Common.Exceptions;
using Shift.Application.Common.Services;
using Shift.Application.Common.Services.Overtime;
using Shift.Application.Features.Expenses;
using Shift.Application.Features.Overtime.Close;
using Shift.Application.Features.Overtime.Mine;
using Shift.Application.Features.Overtime.Readiness;
using Shift.Application.Features.Overtime.Records.Export;
using Shift.Application.Features.Overtime.Records.List;
using Shift.Application.Features.PayItems;
using Shift.Application.Features.Staff.Erase;
using Shift.Application.Features.TimeOff.Balance;
using Shift.Application.Features.TimeOff.Cancel;
using Shift.Application.Features.TimeOff.Decide;
using Shift.Application.Features.Timesheets;
using Shift.Domain.Entities;
using Shift.Infrastructure.Persistence;
using ShiftEntity = Shift.Domain.Entities.Shift;

namespace Shift.Tests;

// Ay sonu paketi: izin bakiyesi, avans/kesinti, günlük cetvel ve onayı, hazırlık.
public class MonthEndTests
{
    private readonly Guid _t = Guid.NewGuid();
    private static readonly DateOnly Today = DateOnly.FromDateTime(BusinessTime.Now());
    private static readonly DateOnly Now = PayrollMonth.Of(Today);
    private static readonly DateOnly Last = Now.AddMonths(-1);   // biten ay
    private readonly FakeTenantProvider _tenant = new();
    private readonly FakeCurrentUserProvider _cu = new();
    private ShiftDbContext _db = null!;
    private Guid _branch, _owner, _manager, _staff, _peer;

    private async Task SetupAsync()
    {
        _tenant.CurrentTenantId = _t;
        _db = new ShiftDbContext(new DbContextOptionsBuilder<ShiftDbContext>().UseInMemoryDatabase(Guid.NewGuid().ToString()).Options, _tenant);
        var branch = new Branch { TenantId = _t, Name = "Merkez" };
        var roles = Enum.GetValues<RoleType>().ToDictionary(r => r, r => new Role { Type = r, Name = r.ToString() });
        _db.AddRange(branch, new Tenant { Id = _t, Name = "Deneme Kafe" });
        _db.AddRange(roles.Values);
        Guid Person(string name, RoleType role)
        {
            var u = new User { TenantId = _t, FullName = name, Email = Guid.NewGuid() + "@x.com", PasswordHash = "x", IsActive = true, HourlyRateOverride = 100 };
            _db.AddRange(u, new UserRole { TenantId = _t, UserId = u.Id, RoleId = roles[role].Id });
            if (role != RoleType.Owner) _db.Add(new UserBranch { TenantId = _t, UserId = u.Id, BranchId = branch.Id });
            return u.Id;
        }
        _branch = branch.Id;
        (_owner, _manager, _staff, _peer) = (Person("Sahip", RoleType.Owner), Person("Müdür", RoleType.Manager),
            Person("=Ayşe <Yılmaz>", RoleType.Staff), Person("Can", RoleType.Staff));
        await _db.SaveChangesAsync();
    }

    private Guid As(Guid user) => (_cu.CurrentUserId = user).Value;
    private LeaveHandlers Leave => new(_db, _cu);
    private PayItemHandlers Pay => new(_db, _cu);
    private TimesheetHandlers Sheets => new(_db, _cu, new OvertimeCalculator(_db));
    private Task Check(object request) => new AccessPolicy(_db, _cu).CheckAsync(request, default);
    private Task Denied(object request) => Assert.ThrowsAsync<ForbiddenAccessException>(() => Check(request));
    private Task<InvalidOperationException> Fails(Func<Task> work) => Assert.ThrowsAsync<InvalidOperationException>(work);

    private async Task<TimeClock> Clock(Guid user, DateOnly day, double? hours)
    {
        var start = day.ToDateTime(new TimeOnly(9, 0), DateTimeKind.Utc);
        var t = new TimeClock { TenantId = _t, UserId = user, BranchId = _branch, CheckInTime = start, CheckOutTime = hours is { } h ? start.AddHours(h) : null };
        _db.Add(t);
        await _db.SaveChangesAsync();
        return t;
    }

    private Task<Guid> Close(Guid user, DateOnly month)
    {
        As(_owner);
        return new CloseOvertimePeriodHandler(_db, new OvertimeCalculator(_db), _cu)
            .Handle(new(user, month, PayrollMonth.End(month)), default);
    }

    // ── İzin ──

    [Theory]
    [InlineData(0, false, 0)]
    [InlineData(1, false, 14)]
    [InlineData(5, false, 14)]
    [InlineData(6, false, 20)]
    [InlineData(14, false, 20)]
    [InlineData(15, false, 26)]
    [InlineData(1, true, 20)]
    [InlineData(15, true, 26)]
    [InlineData(0, true, 0)]
    public void Yillik_Hak_Sinirlari(int years, bool twenty, int days) => Assert.Equal(days, LeaveRules.Entitlement(years, twenty));

    [Fact]
    public void Tatil_Arife_Ve_Hafta_Tatili_Izinden_Sayilmaz()
    {
        // 25–31 Mayıs 2026: salı arife (yarım), çarşamba–cumartesi Kurban.
        var (from, to) = (new DateOnly(2026, 5, 25), new DateOnly(2026, 5, 31));
        Assert.Equal(1.5m, LeaveRules.CountDays(from, to, DayOfWeek.Sunday));
        Assert.Equal(1.5m, LeaveRules.CountDays(from, to, null));
        // Tatilsiz iki hafta + 1 gün: değişken tatilde her tam 7 güne bir gün.
        Assert.Equal(13, LeaveRules.CountDays(new(2026, 6, 1), new(2026, 6, 15), null));
        Assert.Equal(13, LeaveRules.CountDays(new(2026, 6, 1), new(2026, 6, 15), DayOfWeek.Sunday));
        Assert.Equal(6, LeaveRules.CountDays(new(2026, 6, 1), new(2026, 6, 6), null));
    }

    [Fact]
    public void Artik_Gun_Girisi_Ve_Acilisin_Icinden_Gecen_Izin()
    {
        var s = LeaveRules.State(new(2024, 2, 29), false, DayOfWeek.Sunday, [], [], new(2025, 2, 28))!;
        Assert.Equal((14m, new DateOnly(2026, 2, 28)), (s.Remaining, s.NextDate));
        Assert.Equal(0, LeaveRules.State(new(2024, 2, 29), false, null, [], [], new(2025, 2, 27))!.Remaining);

        // Açılış 10 Haziran: 8–12 Haziran izninin yalnız 10–12'si düşer.
        var opening = new LeaveLine(LeaveMovementKind.Opening, new(2026, 6, 10), 10, Guid.NewGuid(), null, Guid.NewGuid());
        var leave = new LeaveSpan(Guid.NewGuid(), new(2026, 6, 8), new(2026, 6, 12), 5);
        var before = new LeaveSpan(Guid.NewGuid(), new(2026, 5, 4), new(2026, 5, 5), 2);
        Assert.Equal(7, LeaveRules.State(new(2020, 1, 1), false, DayOfWeek.Sunday, [opening], [leave, before], new(2026, 12, 1))!.Remaining);
    }

    [Fact]
    public async Task Bakiye_Onay_Iptal_Ve_Onizleme()
    {
        await SetupAsync();
        As(_manager);
        var start = Today.AddYears(-3);
        await Assert.ThrowsAsync<InvalidOperationException>(() => Leave.Handle(new SetLeaveSetupCommand(_staff, start, false, DayOfWeek.Sunday), default));
        await Leave.Handle(new SetLeaveSetupCommand(_staff, start, false, DayOfWeek.Sunday, 10), default);
        await Leave.Handle(new AddLeaveAdjustmentCommand(_staff, -1.5m, "elle"), default);
        // Tatilsiz bir Pazartesi–Salı: test hangi gün koşarsa koşsun izin gelecekte ve iki gün.
        var from = Enumerable.Range(14, 120).Select(Today.AddDays).First(d => d.DayOfWeek == DayOfWeek.Monday
            && LeaveRules.CountDays(d, d.AddDays(1), DayOfWeek.Sunday) == 2);
        var to = from.AddDays(1);
        var id = await Leave.Handle(new RecordTimeOffCommand(_peer, from, to, TimeOffType.Sick), default);
        Assert.NotEqual(Guid.Empty, id);

        var request = new TimeOffRequest { TenantId = _t, UserId = _staff, StartDate = from, EndDate = to, Type = TimeOffType.AnnualPaid };
        _db.Add(request);
        await _db.SaveChangesAsync();
        await Fails(() => Leave.Handle(new RecordTimeOffCommand(_staff, from, to, TimeOffType.Unpaid), default));   // bekleyen var
        var decide = new DecideTimeOffHandler(_db, _cu);
        await Fails(() => decide.Handle(new(request.Id, TimeOffDecision.Approve, null, 3), default));
        await decide.Handle(new(request.Id, TimeOffDecision.Approve, null, 1.5m), default);
        var row = (await Leave.Handle(new LeaveBalancesQuery(), default)).Single(r => r.UserId == _staff);
        // Gelecek yıl dönümü henüz gelmedi: 10 − 1,5 − 1,5; izin "planlanan".
        Assert.Equal((7m, 1.5m, true), (row.Remaining, row.Planned, row.CanEdit));
        var card = await Leave.Handle(new LeaveCardQuery(_staff), default);
        Assert.Equal(row.Remaining, card.Movements[^1].Balance);
        Assert.Equal("Deneme Kafe", card.BusinessName);

        // Personel kendi önizlemesinde ad ve vardiya sayısı görmez.
        As(_staff);
        var mine = await Leave.Handle(new TimeOffPreviewQuery(null, from, to, TimeOffType.AnnualPaid), default);
        Assert.Equal((2m, 7m, 5m), (mine.Days, mine.Remaining, mine.RemainingAfter));
        Assert.Null(mine.SameDays);
        Assert.Null(mine.ShiftCount);
        Assert.Equal(7, (await Leave.Handle(new MyLeaveQuery(), default)).Remaining);
        await Denied(new TimeOffPreviewQuery(_peer, from, to, TimeOffType.AnnualPaid));
        await Check(new TimeOffPreviewQuery(_staff, from, to, TimeOffType.AnnualPaid));
        As(_manager);
        var full = await Leave.Handle(new TimeOffPreviewQuery(_staff, from, to, TimeOffType.AnnualPaid, request.Id), default);
        Assert.Equal("Can", Assert.Single(full.SameDays!).FullName);
        Assert.Equal((8.5m, 6.5m), (full.Remaining, full.RemainingAfter));   // bu talep hariç

        await new CancelTimeOffHandlers(_db, _cu).Handle(new CancelTimeOffCommand(request.Id), default);
        Assert.Equal(8.5m, (await Leave.Handle(new LeaveBalancesQuery(), default)).Single(r => r.UserId == _staff).Remaining);
        await Denied(new SetLeaveSetupCommand(_manager, start, false, null, 5));   // kendi kaydı
        await Denied(new AddLeaveAdjustmentCommand(_manager, 1, "x"));
    }

    [Fact]
    public async Task Kalan_Gun_Yeniden_Yazilinca_Eski_Duzeltme_Ikinci_Kez_Sayilmaz()
    {
        await SetupAsync();
        As(_manager);
        var start = Today.AddYears(-3);
        async Task<decimal?> Left() => (await Leave.Handle(new LeaveBalancesQuery(), default)).Single(r => r.UserId == _staff).Remaining;
        await Leave.Handle(new SetLeaveSetupCommand(_staff, start, false, DayOfWeek.Sunday, 10), default);
        await Leave.Handle(new AddLeaveAdjustmentCommand(_staff, -2, "elle"), default);
        Assert.Equal(8, await Left());
        await Leave.Handle(new SetLeaveSetupCommand(_staff, start, false, DayOfWeek.Sunday, 10), default);
        Assert.Equal(10, await Left());
        await Leave.Handle(new AddLeaveAdjustmentCommand(_staff, 1, "ek"), default);
        await Leave.Handle(new SetLeaveSetupCommand(_staff, start, false, null), default);   // yalnız hafta tatili değişti
        Assert.Equal(11, await Left());
        // Bakiyeyi yalnız karar veren görür: yönetici sahibinkini soramaz.
        await Denied(new TimeOffPreviewQuery(_owner, Today, Today, TimeOffType.AnnualPaid));
    }

    [Fact]
    public async Task Yilini_Burada_Dolduran_Kisinin_Bilgisi_Duzenlenebilir()
    {
        await SetupAsync();
        As(_manager);
        var start = Today.AddDays(-500);
        (await _db.Users.FindAsync(_staff))!.EmploymentStartDate = start;
        await _db.SaveChangesAsync();
        await Leave.Handle(new SetLeaveSetupCommand(_staff, start, true, DayOfWeek.Monday), default);
        Assert.Equal(20, (await Leave.Handle(new LeaveBalancesQuery(), default)).Single(r => r.UserId == _staff).Remaining);
        await Fails(() => Leave.Handle(new SetLeaveSetupCommand(_staff, start.AddDays(-1), true, DayOfWeek.Monday), default));
    }

    [Fact]
    public async Task Yillik_Izin_Pusulada_Aya_Bolunur_Ve_Gece_Vardiyasi_Eksik_Sayilmaz()
    {
        await SetupAsync();
        var (from, to) = (new DateOnly(2026, 9, 28), new DateOnly(2026, 10, 3));   // Pzt–Cmt
        _db.Add(new TimeOffRequest { TenantId = _t, UserId = _staff, StartDate = from, EndDate = to, Type = TimeOffType.AnnualPaid,
            Status = TimeOffStatus.Approved, DeductedDays = 6 });
        await _db.SaveChangesAsync();
        As(_owner);
        async Task<decimal> Days(int month) => (await Pay.Handle(new PayItemsQuery(new(2026, month, 1)), default)).PaidLeaves.Sum(x => x.Days);
        Assert.Equal((3m, 3m, 0m), (await Days(9), await Days(10), await Days(11)));

        var now = new DateTime(2026, 12, 27, 1, 0, 0, DateTimeKind.Utc);
        Assert.False(TimesheetApprovals.OutMissing(now.AddHours(-9), now));
        Assert.True(TimesheetApprovals.OutMissing(now.AddHours(-17), now));
    }

    [Fact]
    public async Task Gunlerin_Toplami_Ay_Toplamina_Esittir()
    {
        await SetupAsync();
        for (var i = 0; i < 20; i++) await Clock(_staff, Last.AddDays(i), 4 + 1 / 7d);   // sayaç saniyeli gelir
        var summary = await new OvertimeCalculator(_db).CalculateForUserAsync(_staff, Last, PayrollMonth.End(Last), default);
        Assert.Equal(summary.TotalHours, summary.Days.Sum(d => d.Hours));
        Assert.All(summary.Days, d => Assert.InRange(d.Hours - d.PaidMinutes / 60m, -0.05m, 0.05m));
    }

    // ── Avans ve kesinti ──

    [Fact]
    public async Task Taksit_Kuruslari_Kapali_Ay_Ve_Kismi_Iptal()
    {
        await SetupAsync();
        Assert.Equal([33.34m, 33.33m, 33.33m], PayItemRules.Split(100, 3));
        As(_owner);
        var ids = await Pay.Handle(new AddPayItemCommand(_staff, PayItemKind.Advance, 100, Today, Last, 3), default);
        await Clock(_staff, Last, 8);
        await Close(_staff, Last);

        await Fails(() => Pay.Handle(new AddPayItemCommand(_staff, PayItemKind.Bonus, 5, Today, Last), default));
        await Fails(() => Pay.Handle(new CancelPayItemCommand(ids[0]), default));
        Assert.Equal(new CancelPayItemResult(2, 1), await Pay.Handle(new CancelPayItemCommand(ids[1], true), default));
        Assert.Equal(3, await _db.PayItems.CountAsync());   // satır silinmez
    }

    [Fact]
    public async Task Odenecek_Tutar_Bordro_Csv_Ve_Saatlerim()
    {
        await SetupAsync();
        await Clock(_staff, Last, 8);   // 800 TL
        As(_owner);
        await Pay.Handle(new AddPayItemCommand(_staff, PayItemKind.Advance, 1000, Today, Last), default);
        await Pay.Handle(new AddPayItemCommand(_staff, PayItemKind.Bonus, 50, Today, Last), default);
        await Pay.Handle(new AddPayItemCommand(_staff, PayItemKind.Deduction, 20, Today, Last, Note: "bardak"), default);
        await Close(_staff, Last);

        var record = Assert.Single(await new ListOvertimeRecordsHandler(_db, _cu).Handle(new(null, null, null), default));
        Assert.Equal((800m, 1000m, 20m, 50m, (decimal?)-170m), (record.GrossAmount, record.Advance, record.Deduction, record.Bonus, record.Payable));
        var csv = System.Text.Encoding.UTF8.GetString((await new ExportOvertimeRecordsHandler(_db, _cu).Handle(new(null, null, null), default)).Content);
        Assert.Contains("Ek Odeme,Avans,Kesinti,Odenecek", csv);
        Assert.Contains("800.00,50.00,1000.00,20.00,-170.00", csv);
        As(_staff);
        var mine = await new MyHoursHandler(_db, _cu, new OvertimeCalculator(_db)).Handle(new(Last), default);
        Assert.Equal((-170m, 3), (mine.Payable, mine.Items.Count));
        Assert.Null(PayTotals.None.Payable(null));
    }

    [Fact]
    public async Task Avans_Talebi_Ve_Yetkiler()
    {
        await SetupAsync();
        As(_staff);
        var id = await Pay.Handle(new RequestAdvanceCommand(900), default);
        await Fails(() => Pay.Handle(new RequestAdvanceCommand(1), default));
        Assert.Single(await _db.Notifications.Where(n => n.Type == NotificationType.AdvanceRequested && n.UserId == _owner).ToListAsync());
        As(_peer);
        await Assert.ThrowsAsync<ForbiddenAccessException>(() => Pay.Handle(new WithdrawAdvanceCommand(id), default));

        As(_manager);
        await Check(new PayItemsQuery(Now));
        await Denied(new AddPayItemCommand(_staff, PayItemKind.Bonus, 1, Today, Now));
        await Denied(new DecideAdvanceCommand(id, true));
        await Denied(new CancelPayItemCommand(id));
        await Denied(new UpdateAdvanceSettingsCommand(false));
        Assert.False((await Pay.Handle(new PayItemsQuery(Now), default)).CanEdit);
        As(_staff);
        await Denied(new PayItemsQuery(Now));
        await Denied(new MonthReadinessQuery(Last));

        As(_owner);
        await Pay.Handle(new DecideAdvanceCommand(id, true, 600, Parts: 2), default);
        var rows = await _db.PayItems.OrderBy(i => i.PartNo).ToListAsync();
        Assert.Equal([(id, 300m, Now), (rows[1].Id, 300m, Now.AddMonths(1))], rows.Select(r => (r.Id, r.Amount, r.Month)));
        Assert.Equal(rows[0].GroupId, rows[1].GroupId);
        await Fails(() => Pay.Handle(new RequestAdvanceCommand(1), default));   // sahip talep açmaz

        await Pay.Handle(new UpdateAdvanceSettingsCommand(false), default);
        As(_staff);
        await Fails(() => Pay.Handle(new RequestAdvanceCommand(1), default));

        // Başka işletme hiçbir şey görmez.
        _tenant.CurrentTenantId = Guid.NewGuid();
        Assert.Empty(await _db.PayItems.ToListAsync());
        await Assert.ThrowsAsync<KeyNotFoundException>(() => Pay.Handle(new CancelPayItemCommand(id), default));
    }

    [Fact]
    public async Task Baslik_Yalniz_Ek_Odemede_Ve_Gider_Odenecegi_Degistirmez()
    {
        await SetupAsync();
        var v = new AddPayItemValidator();
        Assert.True(v.Validate(new AddPayItemCommand(_staff, PayItemKind.Bonus, 50, Today, Now, Title: "Yol yardımı")).IsValid);
        Assert.False(v.Validate(new AddPayItemCommand(_staff, PayItemKind.Advance, 50, Today, Now, Title: "Yol yardımı")).IsValid);
        Assert.False(v.Validate(new AddPayItemCommand(_staff, PayItemKind.Bonus, 50, Today, Now, Title: new string('a', 61))).IsValid);

        await Clock(_staff, Last, 8);   // 800 TL
        As(_owner);
        await Pay.Handle(new AddPayItemCommand(_staff, PayItemKind.Bonus, 50, Today, Last, Title: " Yol yardımı "), default);
        Assert.Equal("Yol yardımı", Assert.Single((await Pay.Handle(new PayItemsQuery(Last), default)).Items).Title);
        Assert.StartsWith("Ek ödeme (Yol yardımı): ", (await _db.Notifications.SingleAsync()).Message);

        As(_staff);
        var mine = () => new MyHoursHandler(_db, _cu, new OvertimeCalculator(_db)).Handle(new(Last), default);
        var before = await mine();
        As(_owner);
        await new ExpenseHandlers(_db, _cu).Handle(new AddExpenseCommand("Temizlik", 999, Today), default);
        As(_staff);
        var after = await mine();
        Assert.Equal((850m, "Yol yardımı"), (after.Payable, Assert.Single(after.Items).Title));
        Assert.Equal(before.Payable, after.Payable);
    }

    // ── Cetvel ──

    [Fact]
    public async Task Cetvel_Gunleri_Toplamla_Ayni_Onay_Eskir_Itiraz_Edilir()
    {
        await SetupAsync();
        for (var i = 0; i < 6; i++) await Clock(_staff, Last.AddDays(i), 9.25);
        await Clock(_peer, Last, null);
        _db.Add(new ShiftEntity
        {
            TenantId = _t, BranchId = _branch, UserId = _staff, Status = ShiftStatus.Published,
            StartTime = Last.AddDays(10).ToDateTime(new(9, 0), DateTimeKind.Utc), EndTime = Last.AddDays(10).ToDateTime(new(17, 0), DateTimeKind.Utc)
        });
        await _db.SaveChangesAsync();

        As(_manager);
        var sheet = await Sheets.Handle(new TimesheetQuery(Last), default);
        var row = sheet.People.Single(p => p.UserId == _staff);
        Assert.Equal(row.TotalHours, row.Cells.Sum(c => c.Minutes) / 60m);
        Assert.Equal((6, 1, TimesheetState.NotSent, true), (row.WorkedDays, row.AbsentDays, row.Approval.State, row.CanSend));
        Assert.Equal(TimesheetFlag.MissingOut, sheet.People.Single(p => p.UserId == _peer).Cells[0].Flag);
        Assert.DoesNotContain(sheet.People, p => p.UserId == _owner);

        var sent = await Sheets.Handle(new SendTimesheetsCommand(Last), default);
        Assert.Equal((1, "Can"), (sent.Sent, Assert.Single(sent.Skipped).Name));
        Assert.Equal(0, (await Sheets.Handle(new SendTimesheetsCommand(Last), default)).Sent);   // yanıt beklenen tekrar gitmez
        var first = await _db.TimesheetApprovals.SingleAsync();

        As(_peer);
        await Assert.ThrowsAsync<ForbiddenAccessException>(() => Sheets.Handle(new RespondTimesheetCommand(first.Id, true), default));
        await Denied(new SendTimesheetsCommand(Last));
        await Clock(_staff, Last.AddDays(7), 2);
        As(_staff);
        await Fails(() => Sheets.Handle(new RespondTimesheetCommand(first.Id, true), default));   // saatler değişti
        var hours = await new MyHoursHandler(_db, _cu, new OvertimeCalculator(_db)).Handle(new(Last), default);
        Assert.Equal((TimesheetState.Outdated, 7), (hours.Approval.State, hours.Days.Count));

        Assert.False(new RespondTimesheetValidator().Validate(new RespondTimesheetCommand(first.Id, false)).IsValid);
        await Sheets.Handle(new RespondTimesheetCommand(first.Id, false, "8'i yanlış", Last.AddDays(7)), default);
        Assert.Contains(await _db.Notifications.ToListAsync(), n => n.Type == NotificationType.TimesheetDisputed && n.UserId == _manager);

        As(_manager);
        var ready = await new MonthReadinessHandler(_db, _cu, new OvertimeCalculator(_db)).Handle(new(Last), default);
        Assert.Equal("Can", Assert.Single(ready.MissingOut).FullName);
        Assert.Equal(1, ready.Approvals.Outdated);
        await Sheets.Handle(new SendTimesheetsCommand(Last, [_staff]), default);
        var second = await _db.TimesheetApprovals.OrderByDescending(a => a.SentAt).FirstAsync();
        Assert.Equal(2, await _db.TimesheetApprovals.CountAsync());   // eskisi kanıt olarak durur
        As(_staff);
        await Sheets.Handle(new RespondTimesheetCommand(second.Id, true), default);
        As(_manager);
        Assert.Equal(TimesheetState.Approved, (await Sheets.Handle(new TimesheetQuery(Last), default)).People.Single(p => p.UserId == _staff).Approval.State);

        // Ayı kapanan kişinin onayı sayımdan düşmez.
        As(_owner);
        await new CloseOvertimePeriodHandler(_db, new OvertimeCalculator(_db), _cu).Handle(new(_staff, Last, PayrollMonth.End(Last)), default);
        Assert.Equal(1, (await new MonthReadinessHandler(_db, _cu, new OvertimeCalculator(_db)).Handle(new(Last), default)).Approvals.Approved);
        Assert.False(new SendTimesheetsValidator().Validate(new SendTimesheetsCommand(Now)).IsValid);
    }

    [Fact]
    public async Task Excel_Acilir_Ve_Formul_Metin_Kalir()
    {
        await SetupAsync();
        await Clock(_staff, Last, 7.5);
        As(_owner);
        var file = await Sheets.Handle(new ExportTimesheetQuery(Last), default);
        using var zip = new ZipArchive(new MemoryStream(file.Content));
        var parts = zip.Entries.ToDictionary(e => e.FullName, e => XDocument.Load(e.Open()));   // hepsi geçerli XML
        XNamespace ns = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
        var sheet = parts["xl/worksheets/sheet1.xml"];
        Assert.Contains(sheet.Descendants(ns + "t"), t => t.Value == "=Ayşe <Yılmaz>");
        Assert.Empty(sheet.Descendants(ns + "f"));
        Assert.Contains(sheet.Descendants(ns + "v"), v => v.Value == "7.5");
        Assert.True(parts.ContainsKey("xl/worksheets/sheet2.xml"));
    }

    // ── Silme ──

    [Fact]
    public async Task Silinen_Kisinin_Defteri_Gider_Para_Satiri_Notsuz_Kalir()
    {
        await SetupAsync();
        As(_owner);
        await Leave.Handle(new SetLeaveSetupCommand(_staff, Today, true, null, 3), default);
        await Pay.Handle(new AddPayItemCommand(_staff, PayItemKind.Deduction, 10, Today, Now, Note: "özel"), default);
        _db.Add(new TimesheetApproval { TenantId = _t, UserId = _staff, Month = Last, SentByUserId = _owner });
        As(_staff);
        await Pay.Handle(new RequestAdvanceCommand(5, "kira"), default);
        var user = await _db.Users.SingleAsync(u => u.Id == _staff);
        user.IsActive = false;
        await _db.SaveChangesAsync();

        As(_owner);
        await new EraseStaffHandler(_db, _cu).Handle(new(_staff), default);
        Assert.Empty(await _db.LeaveEntries.ToListAsync());
        Assert.Null((await _db.TimesheetApprovals.SingleAsync()).Note);   // onay durur, yazdığı not gider
        var items = await _db.PayItems.ToListAsync();
        Assert.Equal(2, items.Count);
        Assert.All(items, i => Assert.Null(i.Note));
        Assert.DoesNotContain(items, i => i.Status == PayItemStatus.Requested);
        Assert.Equal((null, false, null), (user.EmploymentStartDate, user.LeaveMinimumTwenty, user.WeeklyRestDay));
    }
}
