using System.Text;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Authorization;
using Shift.Application.Common.Behaviors;
using Shift.Application.Common.Exceptions;
using Shift.Application.Common.Services;
using Shift.Application.Common.Services.Overtime;
using Shift.Application.Common.Services.Sheets;
using Shift.Application.Features.Overtime.Close;
using Shift.Application.Features.PayrollFiles;
using Shift.Application.Features.Staff.Erase;
using Shift.Application.Features.Timesheets;
using Shift.Domain.Entities;
using Shift.Infrastructure.Persistence;

namespace Shift.Tests;

// Bordro dosyası uçları: cetvelle aynı rakam, güvenlik kapıları, eşleştirmenin hatırlanması.
public partial class PayrollFileTests
{
    private readonly Guid _t = Guid.NewGuid();
    private static readonly DateOnly Month = PayrollMonth.Of(DateOnly.FromDateTime(BusinessTime.Now())).AddMonths(-1);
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
        _db.AddRange(branch, new Tenant { Id = _t, Name = "Deneme" });
        _db.AddRange(roles.Values);
        Guid Person(string name, RoleType role)
        {
            var u = new User { TenantId = _t, FullName = name, Email = Guid.NewGuid() + "@x.com", PasswordHash = "x", IsActive = true, PayrollBasis = PayrollBasis.FullMonth, CreatedAt = Month.AddMonths(-3).ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc) };
            _db.AddRange(u, new UserRole { TenantId = _t, UserId = u.Id, RoleId = roles[role].Id });
            if (role != RoleType.Owner) _db.Add(new UserBranch { TenantId = _t, UserId = u.Id, BranchId = branch.Id });
            return u.Id;
        }
        _branch = branch.Id;
        (_owner, _manager, _staff, _peer) = (Person("Sahip Kişi", RoleType.Owner), Person("Müdür Kişi", RoleType.Manager),
            Person("Ayşe Yılmaz", RoleType.Staff), Person("Can Ak", RoleType.Staff));
        await _db.SaveChangesAsync();
        _cu.CurrentUserId = _owner;
    }

    private PayrollFileHandlers Payroll => new(_db, _cu, new OvertimeCalculator(_db));
    private Task Check(object request) => new AccessPolicy(_db, _cu).CheckAsync(request, default);
    private Task Denied(object request) => Assert.ThrowsAsync<ForbiddenAccessException>(() => Check(request));
    private Task<User> UserAsync(Guid id) => _db.Users.FirstAsync(u => u.Id == id);

    private async Task Clock(Guid user, int day, double? hours)
    {
        var start = Month.AddDays(day - 1).ToDateTime(new TimeOnly(9, 0), DateTimeKind.Utc);
        _db.Add(new TimeClock { TenantId = _t, UserId = user, BranchId = _branch, CheckInTime = start, CheckOutTime = hours is { } h ? start.AddHours(h) : null });
        await _db.SaveChangesAsync();
    }

    private static byte[] Template(params string[] names)
        => Encoding.UTF8.GetBytes("Sicil No;Ad Soyad;Çalışılan Gün;Toplam Saat\r\n" + string.Concat(names.Select(n => $";{n};;\r\n")));

    private static PayrollFillRequest Request(params Guid[] exclude)
        => new(Month, 1, 2, new() { [1] = PayrollFields.Name, [2] = PayrollFields.Actual, [3] = PayrollFields.TotalHours }, Exclude: exclude);

    private Task<PayrollPreviewDto> Preview(PayrollFillRequest request, params string[] names)
        => Payroll.Handle(new PreviewPayrollFileQuery(Template(names), "a.csv", request), default);

    private async Task<PayrollDownload> Fill(PayrollFillRequest request, byte[] file, string name = "puantaj.csv")
        => await Payroll.Handle(new FillPayrollFileCommand(file, name, request), default);

    // ── Cetvelle aynı kaynak ──

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task Saat_Ve_Gun_Toplamlari_Cetvelle_Ayni(bool closed)
    {
        await SetupAsync();
        foreach (var day in Enumerable.Range(2, 12)) await Clock(_staff, day, 9.25);
        await Clock(_peer, 3, 4);
        if (closed)
            await new CloseOvertimePeriodHandler(_db, new OvertimeCalculator(_db), _cu)
                .Handle(new(_staff, Month, PayrollMonth.End(Month)), default);

        var sheet = await new TimesheetHandlers(_db, _cu, new OvertimeCalculator(_db)).Handle(new TimesheetQuery(Month), default);
        var file = await Payroll.Handle(new PayrollFileQuery(Month), default);
        Assert.True(file.Ended);
        Assert.Equal(sheet.People.Select(p => p.UserId), file.People.Select(p => p.UserId));
        foreach (var (a, b) in sheet.People.Zip(file.People))
        {
            Assert.Equal(a.TotalHours, b.Days[PayrollFields.TotalHours]);
            Assert.Equal(a.NormalHours, b.Days[PayrollFields.NormalHours]);
            Assert.Equal(a.OvertimeHours, b.Days[PayrollFields.OvertimeHours]);
            Assert.Equal(a.WorkedDays, b.Days[PayrollFields.Actual]);
            Assert.Equal(a.HolidayDays, b.Days[PayrollFields.HolidayWorked]);
            Assert.Empty(b.Issues);
        }
        Assert.Equal(closed, file.People.Single(p => p.UserId == _staff).Days[PayrollFields.TotalHours] is decimal && sheet.People.Single(p => p.UserId == _staff).IsClosed);
    }

    // ── Kapılar ──

    [Fact]
    public async Task Ise_Giristen_Onceki_Calisma_Engeldir()
    {
        await SetupAsync();
        await Clock(_staff, 2, 8);
        (await UserAsync(_staff)).EmploymentStartDate = Month.AddDays(9);
        await _db.SaveChangesAsync();

        var preview = await Preview(Request(), "Ayşe Yılmaz", "Can Ak");
        var blocker = Assert.Single(preview.Blockers);
        Assert.Equal(("start", "Ayşe Yılmaz: İşe giriş tarihinden önce çalışma kaydı var. Tarihi Ekip'ten düzelt ya da kişiyi dosyadan çıkar."),
            (blocker.Kind, blocker.Text));
        Assert.Equal([_staff], blocker.UserIds);
        await Assert.ThrowsAsync<InvalidOperationException>(() => Fill(Request(), Template("Ayşe Yılmaz", "Can Ak")));
        Assert.True((await Preview(Request(_staff), "Ayşe Yılmaz", "Can Ak")).CanDownload);
    }

    [Fact]
    public async Task Calisilan_Gun_Cetvelle_Tutmuyorsa_Dosya_Verilmez()
    {
        await SetupAsync();
        await Clock(_staff, 2, 0);   // cetvel günü sayar, ücretli dakika yok
        var preview = await Preview(Request(), "Ayşe Yılmaz");
        var blocker = Assert.Single(preview.Blockers);
        Assert.Equal("mismatch", blocker.Kind);
        Assert.Contains("dosya 0, cetvel 1", blocker.Text);
        await Assert.ThrowsAsync<InvalidOperationException>(() => Fill(Request(), Template("Ayşe Yılmaz")));
    }

    [Fact]
    public async Task Kesin_Olmayan_Saat_Ve_Secilmemis_Bos_Gun_Engeldir()
    {
        await SetupAsync();
        await Clock(_staff, 2, null);
        (await UserAsync(_peer)).PayrollBasis = PayrollBasis.Unset;
        await _db.SaveChangesAsync();

        var preview = await Preview(Request(), "Ayşe Yılmaz", "Can Ak");
        Assert.Equal(["uncertain", "basis"], preview.Blockers.Select(b => b.Kind));
        Assert.Equal($"1 kişinin saati kesin değil: Ayşe Yılmaz ({DateText.Days(Month.AddDays(1), Month.AddDays(1))}).", preview.Blockers[0].Text);
        Assert.False(preview.CanDownload);
        // Dosyada olmayan ya da çıkarılan kişi engellemez.
        Assert.True((await Preview(Request(), "Sahip Kişi")).Blockers.All(b => b.Kind == "mapping"));
        Assert.True((await Preview(Request(_staff, _peer), "Ayşe Yılmaz", "Can Ak", "Müdür Kişi")).CanDownload);
    }

    [Fact]
    public async Task Bitmeyen_Ay_Inmez()
    {
        await SetupAsync();
        var preview = await Preview(Request() with { Month = Month.AddMonths(1) }, "Ayşe Yılmaz");
        Assert.Contains(preview.Blockers, b => b.Kind == "month");
    }

    // ── Dosya ve eşleştirme ──

    [Fact]
    public async Task Doldurulan_Duzen_Hatirlanir_Ve_Silinir()
    {
        await SetupAsync();
        await Clock(_staff, 2, 8);
        var file = Template("Ayşe Yılmaz");
        var first = await Payroll.Handle(new ReadPayrollFileQuery(file, "a.csv"), default);
        Assert.Null(first.MappingId);
        Assert.Equal(PayrollFields.Worked, first.Columns[2].Suggestion!.Field);

        var request = Request() with { Columns = new() { [1] = PayrollFields.Name, [2] = PayrollFields.Actual } };
        var preview = await Payroll.Handle(new PreviewPayrollFileQuery(file, "a.csv", request), default);
        Assert.DoesNotContain(preview.Warnings, w => w.Contains("kapatılmadı"));
        Assert.Equal(1, preview.Rows[0].Values[2]);
        Assert.Contains(preview.MissingPeople, p => p.Name == "Can Ak");

        var output = await Fill(request, file, "Kasım puantaj 12345678901.csv");
        Assert.Equal("Kasım puantaj 12345678901-dolu.csv", output.FileName);
        Assert.Contains(";Ayşe Yılmaz;1;", Encoding.UTF8.GetString(output.Content));
        await Fill(request, file, "Kasım puantaj 12345678901.csv");
        var layout = Assert.Single(_db.PayrollLayouts);
        Assert.Equal("Kasım puantaj", layout.Name);
        Assert.DoesNotContain("Ayşe", layout.Settings);

        var again = await Payroll.Handle(new ReadPayrollFileQuery(Template("Can Ak"), "b.csv"), default);
        Assert.Equal(layout.Id, again.MappingId);
        Assert.Equal(PayrollFields.Actual, again.Columns[2].Suggestion!.Field);
        Assert.Null(again.Columns[3].Suggestion);   // kullanıcının seçmediği sütun öyle kalır

        await Payroll.Handle(new DeletePayrollLayoutCommand(layout.Id), default);
        Assert.Empty(_db.PayrollLayouts);
    }

    [Fact]
    public async Task Mikro_Ucretli_Izin_Onerisi_Kontrol_Ister()
    {
        await SetupAsync();
        var read = await Payroll.Handle(new ReadPayrollFileQuery("pt_pkod;pt_kazanc4_tkgun\r\nP1;\r\n"u8.ToArray(), "a.csv"), default);
        Assert.Equal([true, false], read.Columns.Select(c => c.Suggestion!.Sure));
    }

    [Fact]
    public async Task Zirve_Mazeret_Ve_Numarasiz_Kisi_Uyarir_Engellemez()
    {
        await SetupAsync();
        await Clock(_staff, 2, 8);
        _db.Add(new TimeOffRequest { TenantId = _t, UserId = _staff, StartDate = Month.AddDays(9), EndDate = Month.AddDays(9), Type = TimeOffType.Excuse, Status = TimeOffStatus.Approved });
        (await UserAsync(_peer)).PayrollCode = "7";
        await _db.SaveChangesAsync();

        var preview = await Payroll.Handle(new PreviewZirveQuery(Month), default);
        Assert.True(preview.CanDownload);
        Assert.Contains("Mazeret izni Zirve'nin Ücretli İzin sütununa yazıldı. Ücretsizse müşavirine söyle.", preview.Warnings);
        Assert.Contains(preview.Warnings, w => w.Contains("sıra numarasıyla ya da elle") && w.Contains("Ayşe Yılmaz") && !w.Contains("Can Ak"));
        Assert.Equal(12, preview.Columns.Count);

        var file = await Payroll.Handle(new ZirveFileQuery(Month, null, [_owner, _manager]), default);
        var doc = SheetDocument.Read(file.Content, file.FileName);
        Assert.Equal(3, doc.LastRow);
        Assert.Equal("1", doc.Text(2, 6));
    }

    // ── Kişi ayarı ve yetki ──

    [Theory]
    [InlineData("10000000146", false)]
    [InlineData("100 000 001 46", false)]
    [InlineData("1234567890123456789012345678901", false)]
    [InlineData("S-12", true)]
    [InlineData("", true)]
    public void Numara_Kurali(string code, bool valid)
    {
        var result = new SetPayrollPeopleValidator().Validate(new SetPayrollPeopleCommand([new(Guid.NewGuid(), code)]));
        Assert.Equal(valid, result.IsValid);
        if (!valid && code.Length < 20) Assert.Contains(result.Errors, e => e.ErrorMessage == PayrollCodes.TcknMessage);
    }

    [Fact]
    public async Task Numara_Tekildir_Ve_Baska_Isletmenin_Kisisi_Bulunmaz()
    {
        await SetupAsync();
        Task Set(params PayrollPersonSetting[] items) => Payroll.Handle(new SetPayrollPeopleCommand(items), default);
        await Set(new(_staff, " a1 ", PayrollBasis.WorkedDays), new(_peer, "a2"));
        Assert.Equal(("a1", PayrollBasis.WorkedDays), ((await UserAsync(_staff)).PayrollCode!, (await UserAsync(_staff)).PayrollBasis));
        await Assert.ThrowsAsync<InvalidOperationException>(() => Set(new PayrollPersonSetting(_owner, "A1")));
        _db.ChangeTracker.Clear();
        await Set(new(_staff, "a2"), new(_peer, "a1"));   // takas
        await Set(new(_staff, ""), new(_peer));
        Assert.Null((await UserAsync(_staff)).PayrollCode);
        Assert.Equal("a1", (await UserAsync(_peer)).PayrollCode);

        var other = new User { TenantId = Guid.NewGuid(), FullName = "Yabancı", Email = "y@x.com", PasswordHash = "x" };
        _tenant.CurrentTenantId = other.TenantId;
        _db.Add(other);
        await _db.SaveChangesAsync();
        _tenant.CurrentTenantId = _t;
        await Assert.ThrowsAsync<KeyNotFoundException>(() => Set(new PayrollPersonSetting(other.Id, "9")));
        await Assert.ThrowsAsync<InvalidOperationException>(() => Preview(Request() with { Rows = new() { [2] = new(other.Id) } }, "Ayşe Yılmaz"));
    }

    [Fact]
    public async Task Yalniz_Ucret_Izni_Ve_Kisi_Kapsami()
    {
        await SetupAsync();
        object[] all =
        [
            new PayrollFileQuery(Month), new ReadPayrollFileQuery([], "a"), new PreviewPayrollFileQuery([], "a", Request()),
            new FillPayrollFileCommand([], "a", Request()), new PreviewZirveQuery(Month), new ZirveFileQuery(Month),
            new DeletePayrollLayoutCommand(Guid.NewGuid()), new SetPayrollPeopleCommand([new(_staff, "1")])
        ];
        _cu.CurrentUserId = _staff;
        foreach (var request in all) await Denied(request);
        _cu.CurrentUserId = _manager;
        foreach (var request in all) await Check(request);
        await Denied(new SetPayrollPeopleCommand([new(_owner, "1")]));
        await Denied(new PayrollFileQuery(Month, Guid.NewGuid()));
        (await UserAsync(_manager)).PayHidden = true;
        await _db.SaveChangesAsync();
        foreach (var request in all) await Denied(request);
    }

    [Fact]
    public void Suresi_Biten_Isletme_Dosyayi_Indirebilir()
    {
        Assert.False(SubscriptionGate.Closes(new FillPayrollFileCommand([], "a", Request())));
        Assert.True(SubscriptionGate.Closes(new SetPayrollPeopleCommand([])));
    }

    [Fact]
    public async Task Kisi_Silinince_Numarasi_Temizlenir()
    {
        await SetupAsync();
        await Clock(_staff, 2, 8);   // kaydı olan kişinin satırı kalır
        var user = await UserAsync(_staff);
        (user.PayrollCode, user.IsActive) = ("12", false);
        await _db.SaveChangesAsync();
        await new EraseStaffHandler(_db, _cu).Handle(new EraseStaffCommand(_staff), default);
        var erased = await UserAsync(_staff);
        Assert.Equal((null, PayrollBasis.Unset), (erased.PayrollCode, erased.PayrollBasis));
    }
}
