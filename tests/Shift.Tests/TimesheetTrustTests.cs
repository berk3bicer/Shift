using System.IO.Compression;
using System.Security.Cryptography;
using System.Text;
using System.Text.Encodings.Web;
using System.Text.Json;
using System.Xml.Linq;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Services;
using Shift.Application.Common.Services.Overtime;
using Shift.Application.Features.Timesheets;
using Shift.Domain.Entities;
using Shift.Infrastructure.Persistence;

namespace Shift.Tests;

// Puantaj güveni: onay neye verildi, taslak ne zaman konur, şube adını kim görür.
public class TimesheetTrustTests
{
    private static readonly XNamespace Ns = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
    private static readonly DateOnly Today = DateOnly.FromDateTime(BusinessTime.Now());
    private static readonly DateOnly Now = PayrollMonth.Of(Today);
    private static readonly DateOnly Last = Now.AddMonths(-1);   // biten ay

    private readonly Guid _t = Guid.NewGuid();
    private readonly FakeTenantProvider _tenant = new();
    private readonly FakeCurrentUserProvider _cu = new();
    private ShiftDbContext _db = null!;
    private Guid _merkez, _ikinci, _owner, _manager, _staff, _peer;

    // Merkez ve İkinci şubeleri. Yönetici yalnız Merkez'e bağlı; çalışan ikisinde de.
    private async Task SetupAsync()
    {
        _tenant.CurrentTenantId = _t;
        _db = new ShiftDbContext(new DbContextOptionsBuilder<ShiftDbContext>().UseInMemoryDatabase(Guid.NewGuid().ToString()).Options, _tenant);
        var merkez = new Branch { TenantId = _t, Name = "Merkez" };
        var ikinci = new Branch { TenantId = _t, Name = "İkinci" };
        var roles = Enum.GetValues<RoleType>().ToDictionary(r => r, r => new Role { Type = r, Name = r.ToString() });
        _db.AddRange(merkez, ikinci, new Tenant { Id = _t, Name = "Deneme Kafe" });
        _db.AddRange(roles.Values);
        Guid Person(string name, RoleType role, params Branch[] branches)
        {
            var u = new User { TenantId = _t, FullName = name, Email = Guid.NewGuid() + "@x.com", PasswordHash = "x", IsActive = true, HourlyRateOverride = 100 };
            _db.AddRange(u, new UserRole { TenantId = _t, UserId = u.Id, RoleId = roles[role].Id });
            foreach (var b in branches) _db.Add(new UserBranch { TenantId = _t, UserId = u.Id, BranchId = b.Id });
            return u.Id;
        }
        _merkez = merkez.Id;
        _ikinci = ikinci.Id;
        _owner = Person("Sahip", RoleType.Owner);
        _manager = Person("Müdür", RoleType.Manager, merkez);
        _staff = Person("Ayşe", RoleType.Staff, merkez, ikinci);
        _peer = Person("Can", RoleType.Staff, merkez);
        await _db.SaveChangesAsync();
    }

    private Guid As(Guid user) => (_cu.CurrentUserId = user).Value;
    private TimesheetHandlers Sheets => new(_db, _cu, new OvertimeCalculator(_db));

    private static DateTime At(DateOnly day, int h, int m = 0, int s = 0) => day.ToDateTime(new TimeOnly(h, m, s), DateTimeKind.Utc);

    private async Task<TimeClock> Put(Guid user, DateTime checkIn, DateTime? checkOut, Guid? branch = null)
    {
        var clock = new TimeClock { TenantId = _t, UserId = user, BranchId = branch ?? _merkez, CheckInTime = checkIn, CheckOutTime = checkOut };
        _db.Add(clock);
        await _db.SaveChangesAsync();
        return clock;
    }

    private async Task<TimesheetPerson> Row(Guid user, Guid? branch = null)
        => (await Sheets.Handle(new TimesheetQuery(Last, branch), default)).People.Single(p => p.UserId == user);

    // Eski biçim: yalnız günlerin dakikaları, "yyyy-MM-dd:dakika;…" metninin SHA256 onaltılısı.
    private static string OldFingerprint(StaffOvertimeSummary s)
        => Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(
            string.Join(";", s.Days.Select(d => $"{d.Day:yyyy-MM-dd}:{d.PaidMinutes}")))));

    private static Dictionary<string, XDocument> Unzip(byte[] content)
        => new ZipArchive(new MemoryStream(content)).Entries.ToDictionary(e => e.FullName, e => XDocument.Load(e.Open()));

    private static string[] SheetNames(Dictionary<string, XDocument> parts)
        => parts["xl/workbook.xml"].Descendants(Ns + "sheet").Select(s => s.Attribute("name")!.Value).ToArray();

    private static string Text(XDocument sheet) => string.Concat(sheet.Descendants(Ns + "t").Select(t => t.Value));

    private static string Json<T>(T value) => JsonSerializer.Serialize(value, new JsonSerializerOptions { Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping });

    // ── Cetvel onayı: saat değişince eskir, saniye değişince kalır ──

    [Fact]
    public async Task Saat_Degisince_Onay_Eskir_Ve_Toplu_Gonderim_Yeniden_Gider()
    {
        await SetupAsync();
        var clock = await Put(_staff, At(Last, 9), At(Last, 14));
        As(_manager);
        Assert.Equal(1, (await Sheets.Handle(new SendTimesheetsCommand(Last), default)).Sent);
        var id = (await _db.TimesheetApprovals.SingleAsync()).Id;
        As(_staff);
        await Sheets.Handle(new RespondTimesheetCommand(id, true), default);
        As(_manager);
        Assert.Equal(TimesheetState.Approved, (await Row(_staff)).Approval.State);

        clock.CheckInTime = At(Last, 10);
        clock.CheckOutTime = At(Last, 15);
        await _db.SaveChangesAsync();
        Assert.Equal(TimesheetState.Outdated, (await Row(_staff)).Approval.State);

        var again = await Sheets.Handle(new SendTimesheetsCommand(Last), default);
        Assert.Equal((1, 0), (again.Sent, again.Skipped.Count));
    }

    [Fact]
    public async Task Yalniz_Saniye_Degisince_Onay_Kalir()
    {
        await SetupAsync();
        var clock = await Put(_staff, At(Last, 9), At(Last, 14));
        As(_manager);
        await Sheets.Handle(new SendTimesheetsCommand(Last), default);
        As(_staff);
        await Sheets.Handle(new RespondTimesheetCommand((await _db.TimesheetApprovals.SingleAsync()).Id, true), default);

        clock.CheckInTime = At(Last, 9, 0, 40);
        clock.CheckOutTime = At(Last, 14, 0, 40);
        await _db.SaveChangesAsync();
        As(_manager);
        Assert.Equal(TimesheetState.Approved, (await Row(_staff)).Approval.State);
    }

    [Fact]
    public async Task Sube_Degisince_Onay_Eskir()
    {
        await SetupAsync();
        var clock = await Put(_staff, At(Last, 9), At(Last, 14));
        As(_manager);
        await Sheets.Handle(new SendTimesheetsCommand(Last), default);
        As(_staff);
        await Sheets.Handle(new RespondTimesheetCommand((await _db.TimesheetApprovals.SingleAsync()).Id, true), default);

        clock.BranchId = _ikinci;
        await _db.SaveChangesAsync();
        As(_owner);
        Assert.Equal(TimesheetState.Outdated, (await Row(_staff)).Approval.State);
    }

    // Eski onaylar yalnız günlerin dakikasıyla kurulmuştu; yayınla birlikte hepsi eskimesin diye o kuralla okunur.
    [Fact]
    public async Task Eski_Bicim_Parmak_Izi_Ayni_Saatte_Onaylı_Kalir_Sure_Degisince_Eskir()
    {
        await SetupAsync();
        var clock = await Put(_staff, At(Last, 9), At(Last, 14));
        var summary = await new OvertimeCalculator(_db).CalculateForUserAsync(_staff, Last, PayrollMonth.End(Last), default);
        _db.Add(new TimesheetApproval
        {
            TenantId = _t, UserId = _staff, Month = Last, SentAt = DateTime.UtcNow.AddDays(-1), SentByUserId = _manager,
            Fingerprint = OldFingerprint(summary), Status = TimesheetStatus.Approved, TotalHours = summary.TotalHours
        });
        await _db.SaveChangesAsync();
        As(_manager);
        Assert.Equal(TimesheetState.Approved, (await Row(_staff)).Approval.State);

        // Süre aynı, saat kaydı: eski kural yalnız dakikaya bakar → hâlâ onaylı.
        clock.CheckInTime = At(Last, 10);
        clock.CheckOutTime = At(Last, 15);
        await _db.SaveChangesAsync();
        Assert.Equal(TimesheetState.Approved, (await Row(_staff)).Approval.State);

        // Süre değişti → eskir.
        clock.CheckOutTime = At(Last, 16);
        await _db.SaveChangesAsync();
        Assert.Equal(TimesheetState.Outdated, (await Row(_staff)).Approval.State);
    }

    // ── Ay sonu taslağı ve Excel ──

    [Fact]
    public async Task Bekleyen_Cikis_Taslak_Yazar_Ve_Onaylaninca_Taslak_Kalkar()
    {
        await SetupAsync();
        var clock = await Put(_staff, At(Last, 9), At(Last, 14));   // 5 saat
        clock.CheckOutPending = true;
        await _db.SaveChangesAsync();
        As(_owner);

        var dto = await Sheets.Handle(new TimesheetQuery(Last), default);
        Assert.Equal("Taslak: 1 açık kayıt var", dto.Draft);
        var open = Assert.Single(dto.Open);
        Assert.Equal(TimesheetFlag.Pending, open.Flag);
        var cell = dto.People.Single(p => p.UserId == _staff).Cells.Single(c => c.Flag == TimesheetFlag.Pending);
        Assert.Equal(300, cell.Minutes);

        var file = await Sheets.Handle(new ExportTimesheetQuery(Last), default);
        Assert.EndsWith("_taslak.xlsx", file.FileName);
        var parts = Unzip(file.Content);
        Assert.Equal(new[] { "Puantaj", "Özet", "Açık kayıtlar" }, SheetNames(parts));
        var sheet = parts["xl/worksheets/sheet1.xml"];
        Assert.Contains(sheet.Descendants(Ns + "c"), c => c.Attribute("s")?.Value == "10");
        Assert.Contains("Kesin sayma", Text(sheet));

        clock.CheckOutPending = false;
        await _db.SaveChangesAsync();
        var done = await Sheets.Handle(new TimesheetQuery(Last), default);
        Assert.Null(done.Draft);
        Assert.Empty(done.Open);
        var file2 = await Sheets.Handle(new ExportTimesheetQuery(Last), default);
        Assert.DoesNotContain("_taslak", file2.FileName);
        var parts2 = Unzip(file2.Content);
        Assert.Equal(new[] { "Puantaj", "Özet" }, SheetNames(parts2));
        Assert.NotEqual(sheet.ToString(), parts2["xl/worksheets/sheet1.xml"].ToString());
    }

    [Fact]
    public async Task Cikissiz_Eski_Kayit_Soru_Isareti_Olur()
    {
        await SetupAsync();
        await Put(_staff, At(Last, 9), null);
        As(_owner);

        var dto = await Sheets.Handle(new TimesheetQuery(Last), default);
        var open = Assert.Single(dto.Open);
        Assert.Equal(TimesheetFlag.MissingOut, open.Flag);
        Assert.Equal("Taslak: 1 açık kayıt var", dto.Draft);

        var sheet = Unzip((await Sheets.Handle(new ExportTimesheetQuery(Last), default)).Content)["xl/worksheets/sheet1.xml"];
        Assert.Contains(sheet.Descendants(Ns + "c"), c => c.Attribute("s")?.Value == "11" && c.Element(Ns + "is")?.Element(Ns + "t")?.Value == "?");
    }

    [Fact]
    public async Task Suren_Ay_Taslagi_Ay_Suruyor_Diye_Baslar()
    {
        await SetupAsync();
        As(_owner);
        var dto = await Sheets.Handle(new TimesheetQuery(Now), default);
        Assert.StartsWith("Taslak: ay sürüyor", dto.Draft);
        var file = await Sheets.Handle(new ExportTimesheetQuery(Now), default);
        Assert.EndsWith("_taslak.xlsx", file.FileName);
    }

    // ── Şube: yönetici yalnız kendi şubesinin adını görür, saatler kişiye aittir ──

    [Fact]
    public async Task Secili_Sube_Yalniz_Kendi_Saatini_Verir()
    {
        await SetupAsync();
        await Put(_staff, At(Last, 9), At(Last, 13), _merkez);                          // 4 saat Merkez
        await Put(_staff, At(Last.AddDays(1), 9), At(Last.AddDays(1), 12), _ikinci);   // 3 saat İkinci
        await Put(_peer, At(Last, 9), At(Last, 11));                                    // 2 saat, tek şube
        As(_manager);

        // Yönetici Merkez'de: şube seçili ya da seçisiz, aynı görünüm. Diğer şubenin günü ve saati yok.
        foreach (var branch in new Guid?[] { _merkez, null })
        {
            var dto = await Sheets.Handle(new TimesheetQuery(Last, branch), default);
            var row = dto.People.Single(p => p.UserId == _staff);
            Assert.Equal(4m, row.TotalHours);
            Assert.Equal(1, row.WorkedDays);
            var second = row.Cells[1];
            Assert.Equal((0, (DateTime?)null, (DateTime?)null), (second.Minutes, second.FirstIn, second.LastOut));
            Assert.Null(row.NormalHours);
            Assert.Null(row.OvertimeHours);
            Assert.Empty(row.BranchHours);
            Assert.False(row.CanSend);
            Assert.DoesNotContain("İkinci", Json(dto));
            Assert.DoesNotContain("\"Minutes\":180", Json(dto));
            var xml = string.Concat(Unzip((await Sheets.Handle(new ExportTimesheetQuery(Last, branch), default)).Content).Values.Select(d => d.ToString()));
            Assert.DoesNotContain("İkinci", xml);
        }

        // Sahip ikisini de görür.
        As(_owner);
        var owner = await Sheets.Handle(new TimesheetQuery(Last), default);
        var whole = owner.People.Single(p => p.UserId == _staff);
        Assert.Equal(7m, whole.TotalHours);
        Assert.Equal(7m, whole.NormalHours);
        Assert.Equal(new[] { ("Merkez", 4m), ("İkinci", 3m) }, whole.BranchHours.Select(b => (b.Name, b.Hours)));
        Assert.Contains("İkinci", whole.BranchNames);
        Assert.True(whole.CanSend);
        Assert.Equal(4m, (await Sheets.Handle(new TimesheetQuery(Last, _merkez), default)).People.Single(p => p.UserId == _staff).TotalHours);
        Assert.Equal(3m, (await Sheets.Handle(new TimesheetQuery(Last, _ikinci), default)).People.Single(p => p.UserId == _staff).TotalHours);
        Assert.Contains("İkinci", Json(owner));

        // Gönderim: yönetici dağıtamaz (sahibin işi), sahip gönderir.
        As(_manager);
        var refused = await Sheets.Handle(new SendTimesheetsCommand(Last, [_staff]), default);
        Assert.Equal(0, refused.Sent);
        Assert.Contains(refused.Skipped, s => s.Name == "Ayşe" && s.Reason.Contains("İşletme sahibi gönderir"));
        As(_owner);
        Assert.Equal(1, (await Sheets.Handle(new SendTimesheetsCommand(Last, [_staff]), default)).Sent);
    }

    // Yönetici çalışanın başka şubedeki açık ya da bekleyen kaydını görmez; cetvel taslağına girmez, ama gönderemez.
    [Fact]
    public async Task Diger_Sube_Acik_Ve_Bekleyen_Kayit_Yoneticiye_Gorunmez()
    {
        await SetupAsync();
        await Put(_staff, At(Last, 9), At(Last, 13), _merkez);
        await Put(_staff, At(Last.AddDays(2), 9), null, _ikinci);                       // çıkışsız
        var pending = await Put(_staff, At(Last.AddDays(3), 9), At(Last.AddDays(3), 12), _ikinci);
        pending.CheckOutPending = true;
        await _db.SaveChangesAsync();

        As(_manager);
        var dto = await Sheets.Handle(new TimesheetQuery(Last, _merkez), default);
        Assert.Empty(dto.Open);
        Assert.Null(dto.Draft);
        Assert.False(dto.People.Single(p => p.UserId == _staff).CanSend);

        // Sahip aynı iki kaydı açık iş olarak görür.
        As(_owner);
        var owner = await Sheets.Handle(new TimesheetQuery(Last), default);
        Assert.Equal(2, owner.Open.Count(o => o.UserId == _staff));
        Assert.Equal("Taslak: 2 açık kayıt var", owner.Draft);
    }

    [Fact]
    public async Task Sube_Paylari_Toplama_Tam_Esittir()
    {
        await SetupAsync();
        await Put(_staff, At(Last, 9), At(Last, 10, 1), _merkez);                           // 1 sa 1 dk
        await Put(_staff, At(Last.AddDays(1), 9), At(Last.AddDays(1), 11, 1), _ikinci);    // 2 sa 1 dk
        As(_owner);

        var row = (await Sheets.Handle(new TimesheetQuery(Last), default)).People.Single(p => p.UserId == _staff);
        Assert.Equal(row.TotalHours, row.BranchHours.Sum(b => b.Hours));
        Assert.Equal(2, row.BranchHours.Count);
    }

    // Günlük kayıtlar (WorkedEntry) yanıta ya da dışa aktarıma girmez.
    [Fact]
    public async Task Gunluk_Kayitlar_Json_a_Sizmaz()
    {
        await SetupAsync();
        await Put(_staff, At(Last, 9), At(Last, 14));
        var summary = await new OvertimeCalculator(_db).CalculateForUserAsync(_staff, Last, PayrollMonth.End(Last), default);
        Assert.NotEmpty(summary.Entries);
        var json = Json(summary);
        Assert.Contains("\"Days\"", json);
        Assert.DoesNotContain("Entries", json);
    }
}
