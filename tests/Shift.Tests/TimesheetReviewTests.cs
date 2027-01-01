using System.IO.Compression;
using System.Text.Encodings.Web;
using System.Text.Json;
using System.Xml.Linq;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Authorization;
using Shift.Application.Common.Exceptions;
using Shift.Application.Common.Services;
using Shift.Application.Common.Services.Overtime;
using Shift.Application.Features.Timesheets;
using Shift.Domain.Entities;
using Shift.Infrastructure.Persistence;
using ShiftEntity = Shift.Domain.Entities.Shift;

namespace Shift.Tests;

// Puantaj incelemesi: gönderim seçimi, itiraz görünürlüğü, taslak metni, izin/vardiya uyuşmazlıkları, rapor gizliliği, yetki.
public class TimesheetReviewTests
{
    private static readonly XNamespace Ns = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
    private static readonly DateOnly Today = DateOnly.FromDateTime(BusinessTime.Now());
    private static readonly DateOnly Now = PayrollMonth.Of(Today);
    private static readonly DateOnly Last = Now.AddMonths(-1);   // biten ay

    private readonly Guid _t = Guid.NewGuid();
    private readonly FakeTenantProvider _tenant = new();
    private readonly FakeCurrentUserProvider _cu = new();
    private ShiftDbContext _db = null!;
    private Guid _branch, _owner, _manager, _assistant, _staff, _peer;

    // Tek şube: Sahip, Müdür (ClockFix), Asistan Müdür (ClockFix yok), Ayşe ve Can çalışan.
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
        _owner = Person("Sahip", RoleType.Owner);
        _manager = Person("Müdür", RoleType.Manager);
        _assistant = Person("Asistan", RoleType.AssistantManager);
        _staff = Person("Ayşe", RoleType.Staff);
        _peer = Person("Can", RoleType.Staff);
        await _db.SaveChangesAsync();
    }

    private Guid As(Guid user) => (_cu.CurrentUserId = user).Value;
    private TimesheetHandlers Sheets => new(_db, _cu, new OvertimeCalculator(_db));
    private static DateTime At(DateOnly day, int h, int m = 0) => day.ToDateTime(new TimeOnly(h, m), DateTimeKind.Utc);
    private static string Json<T>(T value) => JsonSerializer.Serialize(value, new JsonSerializerOptions { Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping });
    private static Dictionary<string, XDocument> Unzip(byte[] content)
        => new ZipArchive(new MemoryStream(content)).Entries.ToDictionary(e => e.FullName, e => XDocument.Load(e.Open()));
    private static string AllText(Dictionary<string, XDocument> parts)
        => string.Concat(parts.Where(p => p.Key.StartsWith("xl/worksheets/")).Select(p => string.Concat(p.Value.Descendants(Ns + "t").Select(t => t.Value))));

    private async Task<TimeClock> Put(Guid user, DateTime checkIn, DateTime? checkOut)
    {
        var clock = new TimeClock { TenantId = _t, UserId = user, BranchId = _branch, CheckInTime = checkIn, CheckOutTime = checkOut };
        _db.Add(clock);
        await _db.SaveChangesAsync();
        return clock;
    }

    private async Task Leave(Guid user, DateOnly from, DateOnly to, TimeOffType type)
    {
        _db.Add(new TimeOffRequest { TenantId = _t, UserId = user, StartDate = from, EndDate = to, Type = type, Status = TimeOffStatus.Approved });
        await _db.SaveChangesAsync();
    }

    private async Task<TimesheetApproval> SendTo(Guid user)
    {
        As(_manager);
        await Sheets.Handle(new SendTimesheetsCommand(Last, [user]), default);
        return await _db.TimesheetApprovals.Where(a => a.UserId == user).OrderByDescending(a => a.SentAt).FirstAsync();
    }

    private async Task Respond(Guid user, Guid approvalId, bool approve, string? note = null, DateOnly? day = null)
    {
        As(user);
        await Sheets.Handle(new RespondTimesheetCommand(approvalId, approve, note, day), default);
    }

    private async Task<TimesheetPerson> RowFor(Guid viewer, Guid user)
    {
        As(viewer);
        return (await Sheets.Handle(new TimesheetQuery(Last), default)).People.Single(p => p.UserId == user);
    }

    private async Task<Guid> Plan(Guid user, DateOnly day)
    {
        var shift = new ShiftEntity { TenantId = _t, BranchId = _branch, UserId = user, PositionId = Guid.NewGuid(), Status = ShiftStatus.Published, StartTime = At(day, 9), EndTime = At(day, 17) };
        _db.Add(shift);
        await _db.SaveChangesAsync();
        return shift.Id;
    }

    // ── Açık kalan kayıt ve vardiyasız giriş ──

    [Fact]
    public async Task Cikisi_Unutulan_Kayit_Sonraki_Gunlerin_Devamsizligini_Ortmez()
    {
        await SetupAsync();
        var first = await Plan(_staff, Last);
        await Plan(_staff, Last.AddDays(1));
        (await Put(_staff, At(Last, 9), null)).ShiftId = first;   // çıkış hiç yazılmadı
        await _db.SaveChangesAsync();

        var cells = (await RowFor(_owner, _staff)).Cells;

        Assert.Equal(TimesheetFlag.MissingOut, cells.Single(c => c.Date == Last).Flag);
        Assert.Equal(TimesheetFlag.Absent, cells.Single(c => c.Date == Last.AddDays(1)).Flag);
    }

    [Fact]
    public async Task Vardiyasiz_Gunde_Giris_Isaretlenir_Cizelge_Kullanmayanda_Isaretlenmez()
    {
        await SetupAsync();
        await Plan(_staff, Last);
        await Put(_staff, At(Last.AddDays(2), 9), At(Last.AddDays(2), 11));
        await Put(_peer, At(Last.AddDays(2), 9), At(Last.AddDays(2), 11));   // hiç vardiyası yok
        As(_owner);

        var notices = (await Sheets.Handle(new TimesheetQuery(Last), default)).Notices;

        var unplanned = Assert.Single(notices, n => n.Flag == TimesheetFlag.Unplanned);
        Assert.Equal((_staff, (DateOnly?)Last.AddDays(2)), (unplanned.UserId, unplanned.Date));
    }

    // ── 6: toplu gönderim ──

    [Fact]
    public async Task Bos_Liste_Kimseye_Gondermez_Null_Uygun_Herkese()
    {
        await SetupAsync();
        await Put(_staff, At(Last, 9), At(Last, 13));
        await Put(_peer, At(Last, 9), At(Last, 13));
        As(_manager);

        var none = await Sheets.Handle(new SendTimesheetsCommand(Last, []), default);
        Assert.Equal(0, none.Sent);
        Assert.Empty(none.Skipped);
        Assert.Empty(await _db.TimesheetApprovals.ToListAsync());
        Assert.Empty(await _db.Notifications.Where(n => n.Type == NotificationType.TimesheetSent).ToListAsync());

        var everyone = await Sheets.Handle(new SendTimesheetsCommand(Last), default);
        Assert.Equal(2, everyone.Sent);
        Assert.Equal(2, await _db.Notifications.CountAsync(n => n.Type == NotificationType.TimesheetSent));
    }

    // ── 7: itiraz notu ──

    [Fact]
    public async Task Itiraz_Notu_Bildirimde_Yok_Cetvelde_Yalniz_Yetkili_Okur()
    {
        await SetupAsync();
        await Put(_staff, At(Last, 9), At(Last, 13));
        var approval = await SendTo(_staff);
        await Respond(_staff, approval.Id, false, "özel açıklama xyz", Last.AddDays(4));

        var note = await _db.Notifications.SingleAsync(n => n.Type == NotificationType.TimesheetDisputed && n.UserId == _manager);
        Assert.DoesNotContain("özel açıklama xyz", note.Message);
        Assert.Contains("Ayşe", note.Message);

        Assert.Equal("özel açıklama xyz", (await RowFor(_owner, _staff)).Approval.Note);
        Assert.Equal("özel açıklama xyz", (await RowFor(_manager, _staff)).Approval.Note);
        Assert.Null((await RowFor(_assistant, _staff)).Approval.Note);   // ClockFix yok
    }

    // ── 8: biten ay taslağı ve itirazlar ──

    [Fact]
    public async Task Tek_Itiraz_Taslak_Yazar_Gunu_Tasir_Excel_Acik_Kayit_Demez()
    {
        await SetupAsync();
        var day = Last.AddDays(4);
        await Put(_staff, At(Last, 9), At(Last, 13));
        var approval = await SendTo(_staff);
        await Respond(_staff, approval.Id, false, "yanlış", day);

        As(_owner);
        var dto = await Sheets.Handle(new TimesheetQuery(Last), default);
        Assert.Equal("Taslak: 1 itiraz var", dto.Draft);
        var open = Assert.Single(dto.Open);
        Assert.Equal((TimesheetFlag.Disputed, (DateOnly?)day), (open.Flag, open.Date));

        var file = await Sheets.Handle(new ExportTimesheetQuery(Last), default);
        Assert.EndsWith("_taslak.xlsx", file.FileName);
        var text = AllText(Unzip(file.Content));
        Assert.DoesNotContain("Açık kayıt yok", text);
        Assert.Contains($"Taslak: 1 itiraz var. Kesin sayma.", text);
    }

    [Fact]
    public async Task Gun_Verilmeyen_Itiraz_Ayin_Geneli_Olur()
    {
        await SetupAsync();
        await Put(_staff, At(Last, 9), At(Last, 13));
        var approval = await SendTo(_staff);
        await Respond(_staff, approval.Id, false, "genel");

        As(_owner);
        var dto = await Sheets.Handle(new TimesheetQuery(Last), default);
        var open = Assert.Single(dto.Open);
        Assert.Null(open.Date);
        Assert.Equal(TimesheetFlag.Disputed, open.Flag);
        var text = AllText(Unzip((await Sheets.Handle(new ExportTimesheetQuery(Last), default)).Content));
        Assert.Contains("Ayın geneli", text);
    }

    [Fact]
    public async Task Bir_Acik_Kayit_Bir_Itiraz_Ikisini_Birlikte_Yazar()
    {
        await SetupAsync();
        await Put(_staff, At(Last, 9), At(Last, 13));
        var approval = await SendTo(_staff);
        await Respond(_staff, approval.Id, false, "yanlış", Last.AddDays(4));
        await Put(_peer, At(Last, 9), null);   // çıkışsız, yalnız sahibin gördüğü açık iş

        As(_owner);
        var dto = await Sheets.Handle(new TimesheetQuery(Last), default);
        Assert.Equal("Taslak: 1 açık kayıt var, 1 itiraz var", dto.Draft);
        Assert.Equal(2, dto.Open.Count);
    }

    // ── 9: izin ve giriş ──

    [Fact]
    public async Task Izinli_Gun_Girisi_Uyusmazlik_Notu_Olur_Saat_Korunur()
    {
        await SetupAsync();
        var day = Last.AddDays(5);
        await Leave(_staff, day, day, TimeOffType.AnnualPaid);
        await Put(_staff, At(day, 9), At(day, 13));
        As(_owner);

        var dto = await Sheets.Handle(new TimesheetQuery(Last), default);
        Assert.Null(dto.Draft);
        var notice = Assert.Single(dto.Notices);
        Assert.Equal((TimesheetFlag.LeaveClash, (DateOnly?)day), (notice.Flag, notice.Date));
        Assert.Equal(240, dto.People.Single(p => p.UserId == _staff).Cells.Single(c => c.Date == day).Minutes);
    }

    [Fact]
    public async Task Izin_Gunu_Kaydi_Yoksa_Gelmedi_Ve_Not_Yok()
    {
        await SetupAsync();
        var day = Last.AddDays(5);
        await Leave(_staff, day, day, TimeOffType.AnnualPaid);
        As(_owner);

        var dto = await Sheets.Handle(new TimesheetQuery(Last), default);
        var row = dto.People.Single(p => p.UserId == _staff);
        Assert.Equal(TimesheetFlag.None, row.Cells.Single(c => c.Date == day).Flag);
        Assert.Equal(0, row.AbsentDays);
        Assert.Empty(dto.Notices);
    }

    // ── 10: vardiya ve kayıt eşleşmesi ──

    [Fact]
    public async Task Iki_Vardiyadan_Yalniz_Birine_Giris_Eksik_Vardiya_Notu()
    {
        await SetupAsync();
        var day = Last.AddDays(6);
        await Put(_staff, At(day, 9), At(day, 12));
        AddShift(_staff, At(day, 9), At(day, 12), ShiftStatus.Published);
        AddShift(_staff, At(day, 15), At(day, 18), ShiftStatus.Published);
        await _db.SaveChangesAsync();
        As(_owner);

        var dto = await Sheets.Handle(new TimesheetQuery(Last), default);
        Assert.Equal(TimesheetFlag.None, dto.People.Single(p => p.UserId == _staff).Cells.Single(c => c.Date == day).Flag);
        var notice = Assert.Single(dto.Notices);
        Assert.Equal((TimesheetFlag.MissedShift, (DateTime?)At(day, 15)), (notice.Flag, notice.CheckIn));
    }

    [Fact]
    public async Task Iki_Vardiyayi_Kapsayan_Tek_Kayit_Not_Dusurmez_Taslak_Vardiya_Sayilmaz()
    {
        await SetupAsync();
        var day = Last.AddDays(6);
        await Put(_staff, At(day, 9), At(day, 18));
        AddShift(_staff, At(day, 9), At(day, 12), ShiftStatus.Published);
        AddShift(_staff, At(day, 15), At(day, 18), ShiftStatus.Published);
        AddShift(_staff, At(day, 19), At(day, 21), ShiftStatus.Draft);   // taslak: kimse için sayılmaz
        await _db.SaveChangesAsync();
        As(_owner);

        var dto = await Sheets.Handle(new TimesheetQuery(Last), default);
        Assert.Empty(dto.Notices);
        Assert.Null(dto.Draft);
    }

    private void AddShift(Guid user, DateTime start, DateTime end, ShiftStatus status)
        => _db.Add(new ShiftEntity { TenantId = _t, BranchId = _branch, UserId = user, Status = status, StartTime = start, EndTime = end });

    // ── 11: rapor gizliliği ──

    [Fact]
    public async Task Asistan_Hastalik_Izni_Gorur_Yalniz_Izinli_Olur()
    {
        await SetupAsync();
        var day = Last.AddDays(6);
        await Leave(_staff, day, day, TimeOffType.Sick);
        As(_assistant);

        var dto = await Sheets.Handle(new TimesheetQuery(Last), default);
        Assert.False(dto.SeesLeaveType);
        Assert.False(dto.SeesSick);
        var row = dto.People.Single(p => p.UserId == _staff);
        var cell = row.Cells.Single(c => c.Date == day);
        Assert.Equal((null, true, false), (cell.Leave, cell.Away, dto.SeesSick));
        Assert.Equal((0, 1), (row.SickDays, row.AwayDays));
        Assert.Contains("\"Leave\":null", Json(dto));
    }

    [Fact]
    public async Task Sahip_Rapor_Gorur_Pilotta_Rapor_Gizlenir()
    {
        await SetupAsync();
        var day = Last.AddDays(6);
        await Leave(_staff, day, day, TimeOffType.Sick);

        using (PilotMode.Force(false))
        {
            As(_owner);
            var dto = await Sheets.Handle(new TimesheetQuery(Last), default);
            Assert.Equal(TimeOffType.Sick, dto.People.Single(p => p.UserId == _staff).Cells.Single(c => c.Date == day).Leave);
            Assert.True(dto.SeesSick);
        }

        using (PilotMode.Force(true))
        {
            As(_owner);
            var dto = await Sheets.Handle(new TimesheetQuery(Last), default);
            var row = dto.People.Single(p => p.UserId == _staff);
            var cell = row.Cells.Single(c => c.Date == day);
            Assert.Equal((null, true, false), (cell.Leave, cell.Away, dto.SeesSick));
            var text = AllText(Unzip((await Sheets.Handle(new ExportTimesheetQuery(Last), default)).Content));
            Assert.DoesNotContain("Rapor", text);
            Assert.DoesNotContain("R: rapor", text);
        }
    }

    // ── 12: yetki ──

    [Fact]
    public async Task Disa_Aktarma_Yalniz_Yetkili_Yonetici_Ve_Sahip()
    {
        await SetupAsync();
        var policy = new AccessPolicy(_db, _cu);

        As(_assistant);
        await Assert.ThrowsAsync<ForbiddenAccessException>(() => policy.CheckAsync(new ExportTimesheetQuery(Last), default));
        await policy.CheckAsync(new TimesheetQuery(Last), default);

        As(_manager);
        await policy.CheckAsync(new ExportTimesheetQuery(Last), default);

        As(_owner);
        await policy.CheckAsync(new ExportTimesheetQuery(Last), default);
    }
}
