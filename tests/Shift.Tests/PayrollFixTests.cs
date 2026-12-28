using System.Text;
using FluentValidation;
using Shift.Application.Common.Services;
using Shift.Application.Common.Services.Overtime;
using Shift.Application.Common.Services.Sheets;
using Shift.Application.Features.PayrollFiles;
using Shift.Domain.Entities;

namespace Shift.Tests;

// Düzeltme turu S1–S12: bağımsız denemede yanlış rakam yazan durumlar.
public partial class PayrollFileTests
{
    private Task Set(params PayrollPersonSetting[] items) => Payroll.Handle(new SetPayrollPeopleCommand(items), default);

    private static byte[] Csv(params string[] lines) => Encoding.UTF8.GetBytes(string.Join("\r\n", lines) + "\r\n");

    private Task<PayrollPreviewDto> PreviewRaw(PayrollFillRequest request, byte[] file, string name = "a.csv")
        => Payroll.Handle(new PreviewPayrollFileQuery(file, name, request), default);

    private static PayrollFillRequest Map(int headerRow, params (int Column, string Field)[] columns)
        => new(Month, headerRow, headerRow + 1, columns.ToDictionary(c => c.Column, c => c.Field));

    private async Task Leave(Guid user, int from, int to, TimeOffType type, TimeOffStatus status = TimeOffStatus.Approved)
    {
        _db.Add(new TimeOffRequest { TenantId = _t, UserId = user, StartDate = Month.AddDays(from - 1), EndDate = Month.AddDays(to - 1), Type = type, Status = status });
        await _db.SaveChangesAsync();
    }

    private async Task Edit(Guid id, Action<User> change)
    {
        change(await UserAsync(id));
        await _db.SaveChangesAsync();
    }

    [Fact]
    public async Task S1_Numara_Tutup_Ad_Farkliysa_Yazilmaz_Elle_Secilirse_Yazilir()
    {
        await SetupAsync();
        await Set(new PayrollPersonSetting(_staff, "101", PayrollBasis.FullMonth));
        await Clock(_peer, 1, 8);
        var file = Csv("Sicil No;Ad Soyad;Çalışılan Gün", "101;Can Ak;");
        var request = Map(1, (0, PayrollFields.Code), (1, PayrollFields.Name), (2, PayrollFields.Actual));

        var preview = await PreviewRaw(request, file);
        var row = Assert.Single(preview.Rows);
        Assert.Null(row.UserId);
        Assert.Equal("101 numarası Ayşe Yılmaz'ın, satırda Can Ak yazıyor.", row.Note);
        Assert.False(preview.CanDownload);

        var chosen = await PreviewRaw(request with { Rows = new() { [2] = new(_peer) } }, file);
        Assert.Equal("1", $"{Assert.Single(chosen.Rows).Values[2]}");
    }

    [Fact]
    public async Task S2_Pasif_Kisinin_Son_Gunu_Onayli_Rapor_Bitisidir()
    {
        await SetupAsync();
        await Clock(_staff, 2, 8);
        await Leave(_staff, 9, 13, TimeOffType.Sick);
        await Leave(_staff, 20, 25, TimeOffType.Sick, TimeOffStatus.Rejected);
        await Edit(_staff, u => u.IsActive = false);

        var person = (await Payroll.Handle(new PayrollFileQuery(Month), default)).People.Single(p => p.UserId == _staff);
        Assert.Equal(5, person.Days[PayrollFields.Sick]);
    }

    [Fact]
    public async Task S3_Secilmemis_Ayni_Adli_Kisi_Dosyada_Satiri_Yok_Denmez()
    {
        await SetupAsync();
        await Edit(_peer, u => u.FullName = "Ayşe Yılmaz");
        await Clock(_staff, 2, 8);

        var preview = await Preview(Request(), "Ayşe Yılmaz");
        var same = preview.MissingPeople.Where(p => p.Name == "Ayşe Yılmaz").ToList();
        Assert.Equal(2, same.Count);
        Assert.All(same, p => Assert.True(p.Unassigned));
        Assert.Contains(same, p => p.WorkedDays > 0);
        Assert.False(preview.MissingPeople.Single(p => p.Name == "Müdür Kişi").Unassigned);
        Assert.Contains((await Payroll.Handle(new PayrollFileQuery(Month), default)).People, p => p.UserId == _staff && p.WorkedDays == same.Max(s => s.WorkedDays));
    }

    [Theory]
    [InlineData(RowChoice.Clear, "Kemal Eski;")]
    [InlineData(RowChoice.Keep, "Kemal Eski;26")]
    public async Task S4_Yazilmayan_Satirdaki_Eski_Rakam_Icin_Karar_Istenir(string action, string expected)
    {
        await SetupAsync();
        var file = Csv("Ad Soyad;Çalışılan Gün", "Ayşe Yılmaz;20", "Kemal Eski;26");
        var request = Map(1, (0, PayrollFields.Name), (1, PayrollFields.Actual));

        var asked = await PreviewRaw(request, file);
        Assert.True(asked.Rows.Single(r => r.Label == "Kemal Eski").Stale);
        Assert.Contains(asked.Blockers, b => b.Kind == "stale" && b.Text == "1 satırda eski rakam var: boşalt ya da bırak.");

        var decided = request with { Rows = new() { [3] = new(Action: action) } };
        var preview = await PreviewRaw(decided, file);
        Assert.True(preview.CanDownload);
        Assert.Equal(action, preview.Rows.Single(r => r.Label == "Kemal Eski").Action);
        Assert.Contains(expected + "\r\n", Encoding.UTF8.GetString((await Fill(decided, file)).Content));

        // Dosyadan çıkarılan kişinin satırı da aynı kurala uyar.
        var excluded = await PreviewRaw(decided with { Exclude = [_staff] }, file);
        Assert.Contains(excluded.Blockers, b => b.Kind == "stale");
        await Assert.ThrowsAsync<FluentValidation.ValidationException>(async () =>
            await new FillPayrollFileValidator().ValidateAndThrowAsync(new FillPayrollFileCommand(file, "a.csv", request with { Rows = new() { [3] = new(Action: "sil") } })));
    }

    [Fact]
    public async Task S4_Dokunulmayan_Sayisal_Sutun_Uyarir()
    {
        await SetupAsync();
        var file = Csv("Sıra;Ad Soyad;T.C. Kimlik No;Çalışılan Gün;Yemek;İzin Gün", "1;Ayşe Yılmaz;10000000000;;26;2");
        var preview = await PreviewRaw(Map(1, (1, PayrollFields.Name), (3, PayrollFields.Actual)), file);
        Assert.Contains("Yemek, İzin Gün sütunlarındaki değerlere dokunulmadı; geçen aydan kalmış olabilir.", preview.Warnings);
    }

    [Fact]
    public async Task S5_Aydan_Sonra_Giren_Kisi_Listeye_Girmez_Tarihsiz_Olan_Uyarir()
    {
        await SetupAsync();
        var after = PayrollMonth.End(Month).AddDays(1);
        await Edit(_staff, u => u.EmploymentStartDate = after);
        await Edit(_peer, u => u.CreatedAt = after.ToDateTime(new TimeOnly(12, 0), DateTimeKind.Utc));
        await Edit(_manager, u => u.CreatedAt = Month.AddDays(9).ToDateTime(new TimeOnly(12, 0), DateTimeKind.Utc));

        var ids = (await Payroll.Handle(new PayrollFileQuery(Month), default)).People.Select(p => p.UserId).ToList();
        Assert.DoesNotContain(_staff, ids);
        Assert.DoesNotContain(_peer, ids);
        var preview = await Preview(Request(), "Müdür Kişi");
        Assert.Contains("Müdür Kişi'nin işe giriş tarihi yok, ay başından çalışmış sayıldı.", preview.Warnings);
        Assert.DoesNotContain(preview.MissingPeople, p => p.UserId == _staff || p.UserId == _peer);

        // Hesabı sonradan açılsa da o ayda kaydı olan kişi girer.
        await Clock(_peer, 5, 8);
        Assert.Contains((await Payroll.Handle(new PayrollFileQuery(Month), default)).People, p => p.UserId == _peer);
    }

    [Fact]
    public async Task S6_Komsu_Aydaki_Kesin_Olmayan_Kayit_Da_Engeldir()
    {
        await SetupAsync();
        var day = PayrollMonth.End(Month).AddDays(1);
        // Ayın son günü pazarsa komşu gün hesap haftasında değildir.
        if (PayrollMonth.End(Month).DayOfWeek == DayOfWeek.Sunday) day = Month.AddDays(-1);
        if (day < Month && Month.DayOfWeek == DayOfWeek.Monday) return;
        await Clock(_staff, day.DayNumber - Month.DayNumber + 1, null);

        var preview = await Preview(Request(), "Ayşe Yılmaz");
        Assert.Contains(preview.Blockers, b => b.Kind == "uncertain" && b.Text.Contains(DateText.Days(day, day)));
    }

    [Theory]
    [InlineData("Dönem: {0:00}/{1}", true)]
    [InlineData("{1}-{0:00}", true)]
    [InlineData("Tarih: 05.{0:00}.{1}", false)]
    [InlineData("{1}-{0:00}-05", false)]
    public async Task S7_Baska_Ay_Yazan_Dosya_Uyarir(string title, bool warns)
    {
        await SetupAsync();
        var other = Month.AddMonths(-1);
        var file = Csv(string.Format(title, other.Month, other.Year), "Ad Soyad;Çalışılan Gün", "Ayşe Yılmaz;");
        var preview = await PreviewRaw(Map(2, (0, PayrollFields.Name), (1, PayrollFields.Actual)), file);
        Assert.Equal(warns ? DateText.Month(other) : null, preview.MonthMismatch);
    }

    [Fact]
    public async Task S7_Dosya_Adi_Ve_Birden_Cok_Ay()
    {
        await SetupAsync();
        var request = Map(1, (0, PayrollFields.Name), (1, PayrollFields.Actual));
        var file = Csv("Ad Soyad;Çalışılan Gün", "Ayşe Yılmaz;");
        var other = Month.AddMonths(-1);
        var name = DateText.Month(other).Replace(' ', '_');
        Assert.Equal(DateText.Month(other), (await PreviewRaw(request, file, $"puantaj_{name}.csv")).MonthMismatch);
        Assert.Null((await PreviewRaw(request, file, $"puantaj_{DateText.Month(Month)}.csv")).MonthMismatch);
        Assert.Null((await PreviewRaw(request, file, $"{name} {DateText.Month(Month)}.csv")).MonthMismatch);
    }

    [Fact]
    public async Task S8_Calismadigi_Gun_Gelmedi_Sayilmaz()
    {
        await SetupAsync();
        await Set(new PayrollPersonSetting(_staff, null, PayrollBasis.WorkedDays));
        await Clock(_staff, 2, 8);
        _db.Add(new Shift.Domain.Entities.Shift { TenantId = _t, UserId = _staff, BranchId = _branch, Status = ShiftStatus.Published,
            StartTime = Month.AddDays(2).ToDateTime(new TimeOnly(9, 0), DateTimeKind.Utc), EndTime = Month.AddDays(2).ToDateTime(new TimeOnly(17, 0), DateTimeKind.Utc) });
        await _db.SaveChangesAsync();

        var days = (await Payroll.Handle(new PayrollFileQuery(Month), default)).People.Single(p => p.UserId == _staff).Days;
        var off = (int)days[PayrollFields.Off];
        Assert.Equal(1, days[PayrollFields.Absent]);
        Assert.True(off > 10);
        Assert.Equal(off + 1, days[PayrollFields.Missing]);

        var plain = await Preview(Request(), "Ayşe Yılmaz");
        Assert.Contains($"Ayşe Yılmaz'ın {off} günü hiçbir sütuna yazılmadı: o günler kaydı yok.", plain.Warnings);
        var total = Request() with { Columns = new() { [1] = PayrollFields.Name, [2] = PayrollFields.Missing } };
        Assert.DoesNotContain((await Preview(total, "Ayşe Yılmaz")).Warnings, w => w.Contains("hiçbir sütuna"));
        var zirve = await Payroll.Handle(new PreviewZirveQuery(Month), default);
        Assert.Contains(zirve.Warnings, w => w.Contains("hiçbir sütuna"));
    }

    [Fact]
    public async Task S9_Toplam_Satirlari_Kisi_Sayilmaz()
    {
        await SetupAsync();
        var file = Csv("Ad Soyad;Çalışılan Gün", "Ayşe Yılmaz;", "Ara Toplam:;20", "TOPLAM;26", "GENEL TOPLAM;52");
        var request = Map(1, (0, PayrollFields.Name), (1, PayrollFields.Actual));
        var preview = await PreviewRaw(request, file);
        Assert.Equal("Ayşe Yılmaz", Assert.Single(preview.Rows).Label);
        Assert.Contains("TOPLAM;26\r\nGENEL TOPLAM;52", Encoding.UTF8.GetString((await Fill(request, file)).Content));
    }

    [Fact]
    public async Task S10_Yol_Ve_Yemek_Gunu_Birlikte_Onerilir_Ve_Yazilir()
    {
        await SetupAsync();
        await Clock(_staff, 2, 8);
        var file = Csv("Ad Soyad;Yol Gün;Yemek Gün", "Ayşe Yılmaz;;");
        var read = await Payroll.Handle(new ReadPayrollFileQuery(file, "a.csv"), default);
        Assert.Equal([PayrollFields.Actual, PayrollFields.Actual], read.Columns.Skip(1).Select(c => c.Suggestion!.Field));
        var preview = await PreviewRaw(Map(1, (0, PayrollFields.Name), (1, PayrollFields.Actual), (2, PayrollFields.Actual)), file);
        Assert.Equal(("1", "1"), ($"{preview.Rows[0].Values[1]}", $"{preview.Rows[0].Values[2]}"));
    }

    [Fact]
    public async Task S12_Satir_Ozeti()
    {
        await SetupAsync();
        foreach (var day in Enumerable.Range(2, 3)) await Clock(_staff, day, 8);
        await Leave(_staff, 9, 10, TimeOffType.Sick);
        await Leave(_staff, 16, 16, TimeOffType.Unpaid);
        var summary = Assert.Single((await Preview(Request(), "Ayşe Yılmaz")).Rows).Summary!;
        var days = (await Payroll.Handle(new PayrollFileQuery(Month), default)).People.Single(p => p.UserId == _staff).Days;
        Assert.Equal((days[PayrollFields.Worked], 3m, 0, 0m), ((object)summary.Worked, summary.Leave, summary.Absent, summary.Overtime));
    }
}
