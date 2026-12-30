using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Exceptions;
using Shift.Application.Common.Services;
using Shift.Application.Features.Auth.AcceptInvite;
using Shift.Application.Features.Auth.ForgotPassword;
using Shift.Application.Features.Auth.InviteInfo;
using Shift.Application.Features.Staff.Bulk;
using Shift.Application.Features.Staff.Create;
using Shift.Application.Features.Staff.Deactivate;
using Shift.Application.Features.Staff.Erase;
using Shift.Application.Features.Staff.InviteCode;
using Shift.Application.Features.Staff.List;
using Shift.Application.Features.Staff.Reactivate;
using Shift.Application.Features.Staff.ResendInvite;
using Shift.Application.Features.Staff.SetEmail;
using Shift.Application.Features.TimeClocks.Add;
using Shift.Application.Features.TimeOff.Balance;
using Shift.Domain.Entities;
using ShiftEntity = Shift.Domain.Entities.Shift;

namespace Shift.Tests;

// E-postasız ekleme, yüz yüze davet kodu ve sonradan e-posta: kişi hep aynı satırda kalır.
public class EmaillessStaffTests
{
    private static async Task<Guid> AddAsync(FileWorld w, string name = "Ece", string? email = null, string who = "sahip")
        => (await w.SendAsync(who, new CreateStaffCommand(name, email, RoleType.Staff, [w.BranchA], null))).UserId;

    private static Task<InviteCodeResult> CodeAsync(FileWorld w, Guid id, string who = "sahip")
        => w.SendAsync(who, new CreateInviteCodeCommand(id));

    private static string Raw(string url) => url[(url.LastIndexOf('/') + 1)..];
    private static string MailToken(FileWorld w) => CreateStaffTests.ExtractToken(w.Mail.Sent[^1].HtmlBody, "davet");

    private static Task<AcceptInviteResult> AcceptAsync(FileWorld w, string token, string? email = null)
        => w.AnonAsync(new AcceptInviteCommand(token, "YeniSifre1", KvkkText.Version, email));

    private static Task<User> UserAsync(FileWorld w, Guid id) => w.DbAsync(db => db.Users.AsNoTracking().SingleAsync(u => u.Id == id));

    private static async Task<StaffDto> RowAsync(FileWorld w, Guid id)
        => (await w.SendAsync("sahip", new ListStaffQuery())).Single(s => s.Id == id);

    private static async Task InvalidAsync(FileWorld w, string token)
    {
        var info = await Assert.ThrowsAsync<InvalidOperationException>(() => w.AnonAsync(new InviteInfoQuery(token)));
        var accept = await Assert.ThrowsAsync<InvalidOperationException>(() => AcceptAsync(w, token, "gecerli@y.com"));
        Assert.Equal(("Davet bağlantısı geçersiz veya süresi dolmuş.", info.Message), (accept.Message, accept.Message));
    }

    [Fact]
    public async Task Epostasiz_Iki_Kisi_Eklenir_Posta_Gitmez()
    {
        using var w = await FileWorld.CreateAsync();
        var one = await AddAsync(w);
        var two = await AddAsync(w, "Efe", "  ");
        Assert.Empty(w.Mail.Sent);
        foreach (var id in new[] { one, two })
        {
            var user = await UserAsync(w, id);
            Assert.Equal((null, false, "", w.Tenant), (user.Email, user.IsActive, user.PasswordHash, user.TenantId));
        }
        var row = await RowAsync(w, one);
        Assert.Equal((null, false, false), (row.Email, row.IsActive, row.InviteAccepted));
        Assert.Equal(0, await w.DbAsync(db => db.OneTimeTokens.CountAsync()));
    }

    [Fact]
    public async Task Toplu_Karisik_Liste()
    {
        using var w = await FileWorld.CreateAsync();
        var result = await w.SendAsync("sahip", new InviteStaffListCommand(w.BranchA,
            [new("Bir", null, null), new("Iki", "iki@y.com", null), new("Uc", "", "Bar"), new("Dort", "iki@y.com", null), new("Bes", "bozuk", null)]));
        Assert.Equal([StaffRowOutcome.Added, StaffRowOutcome.Invited, StaffRowOutcome.Added, StaffRowOutcome.Rejected, StaffRowOutcome.Rejected],
            result.Select(r => r.Outcome));
        Assert.Equal("iki@y.com", Assert.Single(w.Mail.Sent).To);
        Assert.Equal(2, await w.DbAsync(db => db.Users.CountAsync(u => u.Email == null)));

        // Hiç e-posta yoksa da kayıt yazılır.
        await w.SendAsync("sahip", new InviteStaffListCommand(w.BranchA, [new("Alti", null, null)]));
        Assert.Equal(3, await w.DbAsync(db => db.Users.CountAsync(u => u.Email == null)));
    }

    [Fact]
    public async Task Kod_Kisa_Yasar_Ikinci_Kod_Birinciyi_Oldurur_Posta_Baglantisi_Yasar()
    {
        using var w = await FileWorld.CreateAsync();
        var id = await AddAsync(w, email: "ece@y.com");
        var mail = MailToken(w);
        var first = await CodeAsync(w, id);
        Assert.InRange(first.ExpiresAt, DateTime.UtcNow.AddMinutes(14), DateTime.UtcNow.AddMinutes(15));
        Assert.Equal(DateTimeKind.Utc, first.ExpiresAt.Kind);
        Assert.StartsWith("http://x/davet/", first.Url);
        var second = await CodeAsync(w, id);
        await InvalidAsync(w, Raw(first.Url));
        Assert.True((await w.AnonAsync(new InviteInfoQuery(mail))) is { AsksEmail: false, Email: null });
        Assert.Equal(new InviteInfoResult("Ece", "K", true, "ece@y.com"), await w.AnonAsync(new InviteInfoQuery(Raw(second.Url))));

        // Kod posta değildir: saatlik posta sınırına sayılmaz.
        for (var i = 0; i < LinkMailLimit.PerPersonPerHour; i++) await CodeAsync(w, id);
        await w.SendAsync("sahip", new ResendInviteCommand(id));

        var code = await CodeAsync(w, id);
        await w.DbAsync(async db =>
        {
            var token = await db.OneTimeTokens.IgnoreQueryFilters()
                .SingleAsync(t => t.UserId == id && t.Purpose == TokenPurpose.InviteCode && !t.IsUsed);
            token.ExpiresAt = DateTime.UtcNow.AddMinutes(-1);
            await db.SaveChangesAsync();
        });
        await InvalidAsync(w, Raw(code.Url));
    }

    [Fact]
    public async Task Kodla_Kabul_Ayni_Kisiye_Epostayi_Yazar_Ve_Dogrulama_Yollar()
    {
        using var w = await FileWorld.CreateAsync();
        var id = await AddAsync(w);
        await w.DbAsync(async db =>
        {
            var at = DateTime.UtcNow.AddDays(-1);
            db.Add(new TimeClock { TenantId = w.Tenant, UserId = id, BranchId = w.BranchA, CheckInTime = at, CheckOutTime = at.AddHours(4) });
            db.Add(new ShiftEntity { TenantId = w.Tenant, UserId = id, BranchId = w.BranchA, PositionId = w.Bar, StartTime = at, EndTime = at.AddHours(4) });
            await db.SaveChangesAsync();
        });
        var token = Raw((await CodeAsync(w, id)).Url);

        // E-postasız ve dolu adresli istek reddedilir, kod tüketilmez.
        var missing = await Assert.ThrowsAsync<InvalidOperationException>(() => AcceptAsync(w, token));
        Assert.Equal("E-posta geçersiz.", missing.Message);
        var taken = await Assert.ThrowsAsync<InvalidOperationException>(() => AcceptAsync(w, token, "AYSE@x.com"));
        Assert.Equal("Bu e-posta başka bir hesapta kullanılıyor.", taken.Message);

        Assert.Equal("ece@y.com", (await AcceptAsync(w, token, " Ece@Y.com ")).Email);
        var user = await UserAsync(w, id);
        Assert.Equal(("ece@y.com", true, (DateTime?)null), (user.Email, user.IsActive, user.EmailVerifiedAt));
        var sent = Assert.Single(w.Mail.Sent);
        Assert.Equal("ece@y.com", sent.To);
        CreateStaffTests.ExtractToken(sent.HtmlBody, "eposta-dogrula");
        Assert.DoesNotContain("deneme", sent.TextBody);
        Assert.Equal((1, 1), await w.DbAsync(async db =>
            (await db.Shifts.CountAsync(s => s.UserId == id), await db.TimeClocks.CountAsync(t => t.UserId == id))));
        Assert.True(await w.DbAsync(db => db.Notifications.AnyAsync(n => n.Message == "Ece hesabını açtı, artık giriş yapabilir.")));
        await InvalidAsync(w, token);
        await Assert.ThrowsAsync<InvalidOperationException>(() => CodeAsync(w, id));
    }

    [Fact]
    public async Task Posta_Davetinde_Gonderilen_Eposta_Yok_Sayilir_Acik_Kod_Kapanir()
    {
        using var w = await FileWorld.CreateAsync();
        var id = await AddAsync(w, email: "ece@y.com");
        var mail = MailToken(w);
        var code = Raw((await CodeAsync(w, id)).Url);
        Assert.Equal("ece@y.com", (await AcceptAsync(w, mail, "baska@y.com")).Email);
        Assert.NotNull((await UserAsync(w, id)).EmailVerifiedAt);
        Assert.Single(w.Mail.Sent);
        await InvalidAsync(w, code);
    }

    [Fact]
    public async Task Aktif_Ayrilmis_Ve_Silinmis_Kisiye_Kod_Yok()
    {
        using var w = await FileWorld.CreateAsync();
        var active = await Assert.ThrowsAsync<InvalidOperationException>(() => CodeAsync(w, w.Id["ayse"]));
        Assert.Equal("Kullanıcı zaten aktif, davet gerekmez.", active.Message);
        await w.SendAsync("sahip", new DeactivateStaffCommand(w.Id["ayse"]));
        var id = await AddAsync(w);
        await w.SendAsync("sahip", new DeactivateStaffCommand(id));
        foreach (var gone in new[] { w.Id["ayse"], id })
        {
            var left = await Assert.ThrowsAsync<InvalidOperationException>(() => CodeAsync(w, gone));
            Assert.Equal("Bu kişi pasif. Önce yeniden aç.", left.Message);
            await Assert.ThrowsAsync<InvalidOperationException>(() => w.SendAsync("sahip", new SetStaffEmailCommand(gone, "yeni@y.com")));
            await Assert.ThrowsAsync<InvalidOperationException>(() => w.SendAsync("sahip", new ResendInviteCommand(gone)));
        }
        await w.SendAsync("sahip", new EraseStaffCommand(id));
        await Assert.ThrowsAsync<KeyNotFoundException>(() => CodeAsync(w, id));
    }

    [Fact]
    public async Task Eposta_Eklenir_Duzeltilir_Eski_Baglanti_Olur()
    {
        using var w = await FileWorld.CreateAsync();
        var id = await AddAsync(w);
        var none = await Assert.ThrowsAsync<InvalidOperationException>(() => w.SendAsync("sahip", new ResendInviteCommand(id)));
        Assert.Equal("Bu kişinin e-postası yok. Önce e-postasını ekle.", none.Message);

        await w.SendAsync("sahip", new SetStaffEmailCommand(id, " Yanlis@Y.com "));
        Assert.Equal("yanlis@y.com", (await UserAsync(w, id)).Email);
        var old = MailToken(w);
        var taken = await Assert.ThrowsAsync<InvalidOperationException>(() => w.SendAsync("sahip", new SetStaffEmailCommand(id, "yabanci@x.com")));
        Assert.Equal("Bu e-posta zaten kayıtlı.", taken.Message);
        await w.SendAsync("sahip", new SetStaffEmailCommand(id, "dogru@y.com"));
        Assert.Equal("dogru@y.com", w.Mail.Sent[^1].To);
        await InvalidAsync(w, old);
        await Assert.ThrowsAsync<InvalidOperationException>(() => w.SendAsync("sahip", new SetStaffEmailCommand(w.Id["ayse"], "a@y.com")));
    }

    [Fact]
    public async Task Hesabi_Acilmamis_Kisi_Pasiflesir_Yeniden_Acilir_Eski_Baglanti_Calismaz()
    {
        using var w = await FileWorld.CreateAsync();
        var id = await AddAsync(w, email: "ece@y.com");
        var mail = MailToken(w);
        var code = Raw((await CodeAsync(w, id)).Url);
        var early = await Assert.ThrowsAsync<InvalidOperationException>(() => w.SendAsync("sahip", new ReactivateStaffCommand(id)));
        Assert.StartsWith("Bu kişi daveti henüz kabul etmedi.", early.Message);

        await w.SendAsync("sahip", new DeactivateStaffCommand(id));
        await InvalidAsync(w, mail);
        await InvalidAsync(w, code);
        var row = await RowAsync(w, id);
        Assert.Equal((false, true), (row.IsActive, row.InviteAccepted));
        await Assert.ThrowsAsync<InvalidOperationException>(() => w.SendAsync("sahip", new DeactivateStaffCommand(id)));

        // "Şifremi unuttum" ayrılmış kişiye davet yollamaz.
        var sent = w.Mail.Sent.Count;
        await w.AnonAsync(new ForgotPasswordCommand("ece@y.com"));
        Assert.Equal(sent, w.Mail.Sent.Count);

        await w.SendAsync("sahip", new ReactivateStaffCommand(id));
        var user = await UserAsync(w, id);
        Assert.Equal((false, (DateTime?)null, (DateOnly?)null), (user.IsActive, user.DeactivatedAt, user.EmploymentEndDate));
        Assert.False((await RowAsync(w, id)).InviteAccepted);
        await InvalidAsync(w, mail);
        await CodeAsync(w, id);
    }

    [Fact]
    public async Task Hesabi_Acilmamis_Calisan_Iceride_Olabilir_Ve_Izni_Takip_Edilir()
    {
        using var w = await FileWorld.CreateAsync();
        var id = await AddAsync(w);
        var now = BusinessTime.Now();
        await w.SendAsync("sahip", new AddTimeClockCommand(id, w.BranchA, now.AddHours(-1), null, "Elle giriş"));
        Assert.Contains(await w.SendAsync("sahip", new LeaveBalancesQuery()), r => r.UserId == id);
        await w.SendAsync("sahip", new DeactivateStaffCommand(id));
        Assert.DoesNotContain(await w.SendAsync("sahip", new LeaveBalancesQuery()), r => r.UserId == id);
    }

    [Fact]
    public async Task Yetki_Dogrulama_Yalniz_Posta_Gidecekse_Aranir()
    {
        using var w = await FileWorld.CreateAsync();
        await w.DbAsync(async db =>
        {
            (await db.Users.SingleAsync(u => u.Id == w.Id["sahip"])).EmailVerifiedAt = null;
            await db.SaveChangesAsync();
        });
        var id = await AddAsync(w);
        await w.SendAsync("sahip", new InviteStaffListCommand(w.BranchA, [new("Bir", null, null)]));
        await Assert.ThrowsAsync<ForbiddenAccessException>(() => AddAsync(w, "Efe", "efe@y.com"));
        await Assert.ThrowsAsync<ForbiddenAccessException>(() =>
            w.SendAsync("sahip", new InviteStaffListCommand(w.BranchA, [new("Iki", null, null), new("Uc", "uc@y.com", null)])));
        await Assert.ThrowsAsync<ForbiddenAccessException>(() => CodeAsync(w, id));
        await Assert.ThrowsAsync<ForbiddenAccessException>(() => w.SendAsync("sahip", new SetStaffEmailCommand(id, "a@y.com")));
        Assert.Empty(w.Mail.Sent);
    }

    [Fact]
    public async Task Yetki_Kod_Ve_Eposta_Yalniz_Alt_Kadro_Icin()
    {
        using var w = await FileWorld.CreateAsync();
        var id = await AddAsync(w);
        await CodeAsync(w, id, "yonetici");
        foreach (var (who, target) in new[] { ("uzak", id), ("yonetici", w.Id["yonetici"]), ("can", id), ("bos", id) })
        {
            await Assert.ThrowsAsync<ForbiddenAccessException>(() => CodeAsync(w, target, who));
            await Assert.ThrowsAsync<ForbiddenAccessException>(() => w.SendAsync(who, new SetStaffEmailCommand(target, "a@y.com")));
        }
        // Yönetici, yönetici için kod alamaz.
        var manager = (await w.SendAsync("sahip", new CreateStaffCommand("Mudur", null, RoleType.Manager, [w.BranchA], null))).UserId;
        await Assert.ThrowsAsync<ForbiddenAccessException>(() => CodeAsync(w, manager, "yonetici"));
        await Assert.ThrowsAsync<KeyNotFoundException>(() => CodeAsync(w, id, "yabanci"));
    }
}
