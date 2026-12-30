using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Exceptions;
using Shift.Application.Common.Services;
using Shift.Application.Features.Auth.FixEmail;
using Shift.Application.Features.Auth.ForgotPassword;
using Shift.Application.Features.Auth.ResetPassword;
using Shift.Application.Features.Auth.ResendVerification;
using Shift.Application.Features.Auth.VerifyEmail;
using Shift.Application.Features.Shifts.CommonTimes;
using Shift.Application.Features.Shifts.CreateDays;
using Shift.Domain.Entities;
using ShiftEntity = Shift.Domain.Entities.Shift;

namespace Shift.Tests;

// Vardiya penceresi: birden çok güne ekleme, sık kullanılan saatler, doğrulanmamış e-postayı düzeltme.
public class ShiftWindowTests
{
    private static DateOnly Day(int d) => new(2027, 1, d);
    private static DateTime At(int d, int hour) => new(2027, 1, d, hour, 0, 0, DateTimeKind.Utc);

    private static CreateShiftDaysCommand Cmd(FileWorld w, string? who, int[] days, int start = 9, int end = 17, Guid? branch = null)
        => new(branch ?? w.BranchA, w.Bar, who is null ? null : w.Id[who], days.Select(Day).ToList(), new(start, 0), new(end, 0), null);

    private static Task Add(FileWorld w, params object[] rows) => w.DbAsync(async db =>
    {
        db.AddRange(rows);
        await db.SaveChangesAsync();
    });

    private static ShiftEntity Existing(FileWorld w, string? who, DateTime start, DateTime end, Guid? branch = null, Guid? position = null) => new()
    {
        TenantId = w.Tenant, BranchId = branch ?? w.BranchA, PositionId = position ?? w.Bar,
        UserId = who is null ? null : w.Id[who], StartTime = start, EndTime = end
    };

    private static Task<List<ShiftEntity>> Saved(FileWorld w)
        => w.DbAsync(db => db.Shifts.AsNoTracking().OrderBy(s => s.StartTime).ToListAsync());

    [Fact]
    public async Task Cok_Gun_Taslak_Eklenir()
    {
        using var w = await FileWorld.CreateAsync();
        var result = await w.SendAsync("sahip", Cmd(w, "ayse", [6, 4, 4, 5]));
        Assert.Equal([Day(4), Day(5), Day(6)], result.Shifts.Select(s => s.Day));
        Assert.Empty(result.SkippedDays);
        Assert.Empty(result.Warnings);
        var saved = await Saved(w);
        Assert.Equal(result.Shifts.Select(s => s.ShiftId), saved.Select(s => s.Id));
        Assert.All(saved, s => Assert.Equal((ShiftStatus.Draft, w.Tenant, 8d, DateTimeKind.Utc),
            (s.Status, s.TenantId, (s.EndTime - s.StartTime).TotalHours, s.StartTime.Kind)));
    }

    [Fact]
    public async Task Dolu_Gun_Atlanir_Hepsi_Doluysa_Hata()
    {
        using var w = await FileWorld.CreateAsync();
        // Başka şubedeki vardiya da sayılır; sırt sırta olan sayılmaz.
        await Add(w, Existing(w, "ayse", At(5, 12), At(5, 14), w.BranchB), Existing(w, "ayse", At(4, 17), At(4, 20)));
        var result = await w.SendAsync("sahip", Cmd(w, "ayse", [4, 5, 6]));
        Assert.Equal([Day(4), Day(6)], result.Shifts.Select(s => s.Day));
        Assert.Equal([Day(5)], result.SkippedDays);

        var full = await Assert.ThrowsAsync<InvalidOperationException>(() => w.SendAsync("sahip", Cmd(w, "ayse", [4, 5, 6])));
        Assert.Equal("Bu kişinin seçtiğin günlerin hepsinde bu saatlerde vardiyası var.", full.Message);
        Assert.Equal(4, (await Saved(w)).Count);
    }

    [Fact]
    public async Task Gece_Vardiyasi_Ertesi_Gun_Biter_Onceki_Gecenin_Tasmasi_Cakisma_Sayilir()
    {
        using var w = await FileWorld.CreateAsync();
        var result = await w.SendAsync("sahip", Cmd(w, "ayse", [4, 5], 22, 6));
        Assert.Equal(2, result.Shifts.Count);
        Assert.All(await Saved(w), s => Assert.Equal((8d, s.StartTime.Date.AddDays(1)), ((s.EndTime - s.StartTime).TotalHours, s.EndTime.Date)));
        // 7 Ocak 05:00–09:00, 6 Ocak gecesinin taşmasıyla çakışır.
        await Add(w, Existing(w, "ayse", At(7, 5), At(7, 9)));
        Assert.Equal([Day(6)], (await w.SendAsync("sahip", Cmd(w, "ayse", [6, 8], 22, 6))).SkippedDays);
    }

    [Theory]
    [InlineData(9, 9, new[] { 4 }, "Başlangıç ve bitiş saati farklı olmalı.")]
    [InlineData(9, 17, new int[0], "En az 1, en çok 7 gün seç.")]
    [InlineData(9, 17, new[] { 4, 5, 6, 7, 8, 9, 10, 11 }, "En az 1, en çok 7 gün seç.")]
    public async Task Gecersiz_Istek(int start, int end, int[] days, string message)
    {
        using var w = await FileWorld.CreateAsync();
        var error = await Assert.ThrowsAsync<FluentValidation.ValidationException>(() => w.SendAsync("sahip", Cmd(w, "ayse", days, start, end)));
        Assert.Equal(message, Assert.Single(error.Errors).ErrorMessage);
    }

    [Fact]
    public async Task Acik_Vardiyada_Atlama_Ve_Uyari_Yok()
    {
        using var w = await FileWorld.CreateAsync();
        await Add(w, Existing(w, null, At(4, 9), At(4, 17)));
        var result = await w.SendAsync("sahip", Cmd(w, null, [4, 5]));
        Assert.Equal(2, result.Shifts.Count);
        Assert.Empty(result.SkippedDays);
        Assert.Empty(result.Warnings);
    }

    [Fact]
    public async Task Uyarilar_Birlikte_Hesaplanir_Ve_Tekrar_Etmez()
    {
        using var w = await FileWorld.CreateAsync();
        var ayse = w.Id["ayse"];
        await Add(w,
            new OvertimeSettings { TenantId = w.Tenant, LaborCheckMode = LaborCheckMode.RequireReason, LaborToleranceMinutes = 0 },
            new Availability { TenantId = w.Tenant, UserId = ayse, DayOfWeek = DayOfWeek.Monday, StartTime = new(9, 0), EndTime = new(10, 0), Status = AvailabilityStatus.Approved },
            new Availability { TenantId = w.Tenant, UserId = ayse, DayOfWeek = DayOfWeek.Tuesday, StartTime = new(9, 0), EndTime = new(10, 0), Status = AvailabilityStatus.Approved },
            new TimeOffRequest { TenantId = w.Tenant, UserId = ayse, StartDate = Day(5), EndDate = Day(6), Status = TimeOffStatus.Approved });
        // Tek tek hiçbiri hafta tatilini bozmaz; yedisi birlikte bozar.
        var result = await w.SendAsync("sahip", Cmd(w, "ayse", [4, 5, 6, 7, 8, 9, 10]));
        Assert.Equal(7, result.Shifts.Count);
        Assert.Equal(result.Warnings.Distinct(), result.Warnings);
        Assert.Single(result.Warnings, m => m.Contains("müsait değil"));
        Assert.Single(result.Warnings, m => m.Contains("onaylı izinde"));
        var alone = await w.SendAsync("sahip", Cmd(w, "can", [4]));
        Assert.Empty(alone.Warnings);
        Assert.Contains(result.Warnings, m => m.Contains("tatil", StringComparison.OrdinalIgnoreCase) || m.Contains("45 saat"));
    }

    [Fact]
    public async Task Yetki_Sube_Kisi_Ve_Isletme()
    {
        using var w = await FileWorld.CreateAsync();
        await w.SendAsync("yonetici", Cmd(w, "ayse", [4]));
        foreach (var (who, command) in new[]
        {
            ("yonetici", Cmd(w, "bora", [4], branch: w.BranchB)), ("yonetici", Cmd(w, "bora", [4])),
            ("ayse", Cmd(w, "ayse", [5])), ("bos", Cmd(w, "ayse", [5]))
        })
            await Assert.ThrowsAsync<ForbiddenAccessException>(() => w.SendAsync(who, command));
        var other = await Assert.ThrowsAsync<InvalidOperationException>(() => w.SendAsync("yabanci", Cmd(w, null, [4])));
        Assert.Equal("Şube bulunamadı.", other.Message);
        await Assert.ThrowsAsync<ForbiddenAccessException>(() => w.SendAsync("yonetici", new CommonShiftTimesQuery(w.BranchB, Day(4))));
        await Assert.ThrowsAsync<ForbiddenAccessException>(() => w.SendAsync("ayse", new CommonShiftTimesQuery(w.BranchA, Day(4))));
        Assert.Empty(await w.SendAsync("yabanci", new CommonShiftTimesQuery(w.BranchA, Day(30))));
        Assert.Single(await Saved(w));
    }

    [Fact]
    public async Task Sik_Saatler_28_Gun_Sira_Ve_Sube()
    {
        using var w = await FileWorld.CreateAsync();
        var before = At(29, 0);
        ShiftEntity S(int daysBack, int hour, Guid? branch = null, Guid? position = null, string? who = "ayse")
            => Existing(w, who, before.AddDays(-daysBack).AddHours(hour), before.AddDays(-daysBack).AddHours(hour + 8), branch, position);
        await Add(w,
            S(28, 9), S(1, 9, who: null), S(2, 9, who: "can"),
            S(3, 13), S(4, 13),
            S(5, 9, position: w.Kasa),
            S(29, 7), S(0, 7), S(0, 7),          // pencere dışı
            S(1, 6, w.BranchB));
        var result = await w.SendAsync("yonetici", new CommonShiftTimesQuery(w.BranchA, Day(29)));
        Assert.Equal(
            [new(w.Bar, "09:00", "17:00", 3), new(w.Bar, "13:00", "21:00", 2), new CommonShiftTime(w.Kasa, "09:00", "17:00", 1)],
            result);
    }

    [Fact]
    public void Istek_Panelin_Gonderdigi_Bicimden_Okunur()
    {
        var command = JsonSerializer.Deserialize<CreateShiftDaysCommand>(
            """{"branchId":"00000000-0000-0000-0000-000000000001","positionId":"00000000-0000-0000-0000-000000000002","userId":null,"days":["2027-01-04"],"start":"09:00","end":"17:00","notes":null}""",
            JsonSerializerOptions.Web)!;
        Assert.Equal((new TimeOnly(9, 0), new TimeOnly(17, 0), Day(4)), (command.Start, command.End, command.Days.Single()));
    }

    // ── E-posta düzeltme ──

    private static async Task<FileWorld> UnverifiedAsync(string who = "sahip")
    {
        var w = await FileWorld.CreateAsync();
        await w.DbAsync(async db =>
        {
            var user = await db.Users.SingleAsync(u => u.Id == w.Id[who]);
            (user.EmailVerifiedAt, user.PasswordHash) = (null, BCrypt.Net.BCrypt.HashPassword("Sifre123"));
            await db.SaveChangesAsync();
        });
        return w;
    }

    private static Task<User> Me(FileWorld w, string who) => w.DbAsync(db => db.Users.AsNoTracking().SingleAsync(u => u.Id == w.Id[who]));

    [Theory]
    [InlineData("yeni@y.com", "yanlis", "Şifren yanlış.")]
    [InlineData("bozuk", "Sifre123", "E-posta geçersiz.")]
    [InlineData(" SAHIP@x.com ", "Sifre123", "Bu zaten şimdiki adresin.")]
    [InlineData("YABANCI@x.com", "Sifre123", "Bu e-posta başka bir hesapta kullanılıyor.")]
    [InlineData("can@x.com", "Sifre123", "Bu e-posta başka bir hesapta kullanılıyor.")]
    public async Task Eposta_Reddedilir(string email, string password, string message)
    {
        using var w = await UnverifiedAsync();
        var error = await Assert.ThrowsAnyAsync<InvalidOperationException>(() => w.SendAsync("sahip", new FixMyEmailCommand(email, password)));
        Assert.Equal(message, error.Message);
        Assert.Equal("sahip@x.com", (await Me(w, "sahip")).Email);
        Assert.Empty(w.Mail.Sent);
    }

    [Fact]
    public async Task Dogrulanmis_Eposta_Degismez()
    {
        using var w = await FileWorld.CreateAsync();
        var error = await Assert.ThrowsAsync<InvalidOperationException>(() => w.SendAsync("sahip", new FixMyEmailCommand("a@y.com", "x")));
        Assert.Equal("E-postan zaten doğrulandı.", error.Message);
    }

    [Theory]
    [InlineData("sahip")]
    [InlineData("ayse")]
    public async Task Eposta_Duzelir_Eski_Baglantilar_Olur_Yenisi_Dogrular(string who)
    {
        using var w = await UnverifiedAsync(who);
        await w.SendAsync(who, new ResendVerificationCommand());
        var oldVerify = CreateStaffTests.ExtractToken(w.Mail.Sent[^1].HtmlBody, "eposta-dogrula");
        await w.AnonAsync(new ForgotPasswordCommand(who + "@x.com"));
        var oldReset = CreateStaffTests.ExtractToken(w.Mail.Sent[^1].HtmlBody, "sifre-sifirla");

        await w.SendAsync(who, new FixMyEmailCommand(" Dogru@Y.com ", "Sifre123"));
        var user = await Me(w, who);
        Assert.Equal(("dogru@y.com", (DateTime?)null), (user.Email, user.EmailVerifiedAt));
        Assert.Equal("dogru@y.com", w.Mail.Sent[^1].To);
        var fresh = CreateStaffTests.ExtractToken(w.Mail.Sent[^1].HtmlBody, "eposta-dogrula");

        await Assert.ThrowsAsync<InvalidOperationException>(() => w.AnonAsync(new VerifyEmailCommand(oldVerify)));
        await Assert.ThrowsAsync<InvalidOperationException>(() => w.AnonAsync(new ResetPasswordCommand(oldReset, "BaskaSifre1")));
        Assert.Null((await Me(w, who)).EmailVerifiedAt);
        await w.AnonAsync(new VerifyEmailCommand(fresh));
        Assert.NotNull((await Me(w, who)).EmailVerifiedAt);
    }

    [Fact]
    public async Task Eposta_Duzeltme_Saatlik_Posta_Sinirina_Takilir()
    {
        using var w = await UnverifiedAsync();
        for (var i = 0; i < LinkMailLimit.PerPersonPerHour; i++)
            await w.SendAsync("sahip", new FixMyEmailCommand($"a{i}@y.com", "Sifre123"));
        await Assert.ThrowsAsync<InvalidOperationException>(() => w.SendAsync("sahip", new FixMyEmailCommand("son@y.com", "Sifre123")));
        Assert.Equal("a2@y.com", (await Me(w, "sahip")).Email);
    }
}
