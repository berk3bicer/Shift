using System.Text;
using Shift.Application.Common.Services;
using Shift.Application.Common.Services.Overtime;
using Shift.Application.Common.Services.Sheets;
using Shift.Application.Features.PayrollFiles;
using Shift.Application.Features.Staff.Reactivate;
using Shift.Domain.Entities;

namespace Shift.Tests;

// Düzeltme turu 2 (T1–T6).
public partial class PayrollFileTests
{
    private async Task<PayrollPersonDto> Person(Guid id)
        => (await Payroll.Handle(new PayrollFileQuery(Month), default)).People.Single(p => p.UserId == id);

    [Fact]
    public async Task T1_Ayrilis_Gunu_Tahmin_Edilmez_Sorulur()
    {
        await SetupAsync();
        await Clock(_staff, 2, 8);
        await Clock(_staff, 6, 8);
        await Leave(_staff, 7, 9, TimeOffType.Sick);     // son kayda bitişik
        await Leave(_staff, 12, 14, TimeOffType.Unpaid); // araya hafta sonu girmiş
        await Leave(_staff, 20, 22, TimeOffType.Sick);   // kopuk
        await Edit(_staff, u => u.IsActive = false);

        var person = await Person(_staff);
        Assert.Equal((false, null, Month.AddDays(13)), (person.Active, person.EndDate, person.SuggestedEndDate));
        var asked = await Preview(Request(), "Ayşe Yılmaz");
        var blocker = Assert.Single(asked.Blockers);
        Assert.Equal(("end", "Ayşe Yılmaz'ın ayrıldığı günü yaz."), (blocker.Kind, blocker.Text));

        // Kayıttan ve girişten önceki, ileri tarihli gün; aktif kişi.
        await Assert.ThrowsAsync<InvalidOperationException>(() => Set(new PayrollPersonSetting(_staff, EndDate: Month.AddDays(4))));
        await Assert.ThrowsAsync<InvalidOperationException>(() => Set(new PayrollPersonSetting(_staff, EndDate: DateOnly.FromDateTime(BusinessTime.Now()).AddDays(3))));
        await Assert.ThrowsAsync<InvalidOperationException>(() => Set(new PayrollPersonSetting(_peer, EndDate: Month.AddDays(9))));

        // Ayrılıştan sonraki izin sayılmaz.
        await Set(new PayrollPersonSetting(_staff, EndDate: Month.AddDays(7)));
        person = await Person(_staff);
        Assert.Equal(Month.AddDays(7), person.EndDate);
        Assert.Equal((2, 0), ((int)person.Days[PayrollFields.Sick], (int)person.Days[PayrollFields.Unpaid]));
        var ready = await Preview(Request(), "Ayşe Yılmaz");
        Assert.True(ready.CanDownload);
        Assert.Contains(ready.Warnings, w => w.StartsWith("Ayrılış gününden sonraki izin ya da rapor sayılmadı."));

        // Sonradan girilen kayıt engeldir.
        await Clock(_staff, 15, 8);
        Assert.Contains((await Preview(Request(), "Ayşe Yılmaz")).Blockers, b => b.Kind == "start" && b.Text.Contains("Ayrıldığı günden sonra"));

        await new ReactivateStaffHandler(_db).Handle(new ReactivateStaffCommand(_staff), default);
        Assert.Null((await UserAsync(_staff)).EmploymentEndDate);
        Assert.True((await Person(_staff)).Active);
    }

    [Fact]
    public async Task T1_Pasiflestirme_Gunu_Oneriyi_Sinirlar_Aydan_Once_Ayrilan_Girmez_Davetli_Sorulmaz()
    {
        await SetupAsync();
        await Clock(_staff, 2, 8);
        await Leave(_staff, 3, 20, TimeOffType.Sick);
        await Edit(_staff, u => (u.IsActive, u.DeactivatedAt) = (false, Month.AddDays(9).ToDateTime(new TimeOnly(9, 0), DateTimeKind.Utc)));
        Assert.Equal(Month.AddDays(9), (await Person(_staff)).SuggestedEndDate);

        // Daveti bekleyen kişi ayrılmış sayılmaz.
        await Edit(_peer, u => (u.IsActive, u.PasswordHash) = (false, ""));
        await Clock(_peer, 3, 8);
        Assert.True((await Person(_peer)).Active);
        Assert.DoesNotContain((await Preview(Request(), "Can Ak")).Blockers, b => b.Kind == "end" && b.UserIds.Contains(_peer));

        await Edit(_manager, u => (u.IsActive, u.EmploymentEndDate) = (false, Month.AddDays(-1)));
        Assert.DoesNotContain((await Payroll.Handle(new PayrollFileQuery(Month), default)).People, p => p.UserId == _manager);
    }

    [Fact]
    public async Task T2_Ileri_Tarihli_Giris_Kaydi_Olani_Dusurmez()
    {
        await SetupAsync();
        await Clock(_staff, 2, 8);
        await Edit(_staff, u => u.EmploymentStartDate = PayrollMonth.End(Month).AddDays(20));

        var preview = await Preview(Request(), "Ayşe Yılmaz");
        Assert.Contains(preview.Blockers, b => b.Kind == "start" && b.UserIds.Contains(_staff));
    }

    [Fact]
    public async Task T3_Baska_Subede_Calisan_Uyarir()
    {
        await SetupAsync();
        await Clock(_staff, 2, 8);
        var other = new Branch { TenantId = _t, Name = "İkinci" };
        var start = Month.AddDays(3).ToDateTime(new TimeOnly(9, 0), DateTimeKind.Utc);
        _db.AddRange(other, new TimeClock { TenantId = _t, UserId = _staff, BranchId = other.Id, CheckInTime = start, CheckOutTime = start.AddHours(8) });
        await _db.SaveChangesAsync();

        const string warning = "Ayşe Yılmaz başka şubede de çalıştı; saatleri bütün şubeleri kapsar. İki dosyaya birden yazma.";
        Assert.Contains(warning, (await Preview(Request() with { BranchId = _branch }, "Ayşe Yılmaz")).Warnings);
        Assert.DoesNotContain(warning, (await Preview(Request(), "Ayşe Yılmaz")).Warnings);
    }

    [Theory]
    [InlineData("2026 Ekim puantajı", true)]
    [InlineData("Ekim Ayı 2026", true)]
    [InlineData("Dönem 10.2026", true)]
    [InlineData("01.10.2026 - 31.10.2026", true)]
    [InlineData("Tarih 31.10.2026", false)]
    [InlineData("26.09.2026-25.10.2026", false)]
    public void T4_Donem_Yazimlari(string title, bool found)
    {
        var doc = SheetDocument.Read(Encoding.UTF8.GetBytes($"{title};x\r\nAd Soyad;Gün\r\n"), "a.csv", null);
        Assert.Equal(found ? new DateOnly(2026, 10, 1) : null, FileMonth.Other(doc, 2, "a.csv", new DateOnly(2026, 11, 1)));
    }

    [Fact]
    public async Task T5_Elle_Secilip_Sonra_Yazma_Denen_Satirda_Karar_Istenir()
    {
        await SetupAsync();
        var file = Csv("Ad Soyad;Çalışılan Gün", "Ayşe Yılmaz;20", "Can Ak;");
        var request = Map(1, (0, PayrollFields.Name), (1, PayrollFields.Actual)) with { Rows = new() { [2] = new() } };

        var preview = await PreviewRaw(request, file);
        var row = preview.Rows.Single(r => r.Label == "Ayşe Yılmaz");
        Assert.Equal((null, true, null), (row.UserId, row.Stale, row.Action));
        Assert.Contains(preview.Blockers, b => b.Kind == "stale");
    }

    [Fact]
    public async Task T6_Ad_Yalniz_Gercekten_Farkliysa_Isaretlenir()
    {
        await SetupAsync();
        var same = await Preview(Request(), "AYŞE  YILMAZ");
        Assert.False(Assert.Single(same.Rows).NameDiffers);
        var other = await PreviewRaw(Request() with { Rows = new() { [2] = new(_peer) } }, Template("Ayşe Yılmaz"));
        Assert.True(Assert.Single(other.Rows).NameDiffers);
    }
}
