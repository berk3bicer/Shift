using System.Net;
using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Shift.API.RateLimiting;
using Shift.Application.Common;
using Shift.Application.Common.Exceptions;
using Shift.Application.Common.Security;
using Shift.Application.Common.Services;
using Shift.Application.Common.Services.Overtime;
using Shift.Application.Features.Auth.Logout;
using Shift.Application.Features.Auth.Refresh;
using Shift.Application.Features.Overtime.Approvals;
using Shift.Application.Features.Overtime.Close;
using Shift.Application.Features.Staff.ChangePosition;
using Shift.Application.Features.Staff.Create;
using Shift.Application.Features.Staff.Deactivate;
using Shift.Application.Features.TimeClocks.Approve;
using Shift.Application.Features.TimeClocks.ClockIn;
using Shift.Domain.Entities;
using Shift.Infrastructure.Persistence;
using ShiftEntity = Shift.Domain.Entities.Shift;

namespace Shift.Tests;

// 2026-12-22 proje denetiminde bulunan kritik hataların kalıcı testleri.
public class AuditFixTests
{
    private sealed record Ctx(ShiftDbContext Db, Guid Tenant, Guid User, Guid Branch, Guid Position, FakeCurrentUserProvider Cu);

    private static async Task<Ctx> SetupAsync()
    {
        var tenant = Guid.NewGuid();
        var db = new ShiftDbContext(
            new DbContextOptionsBuilder<ShiftDbContext>().UseInMemoryDatabase(Guid.NewGuid().ToString()).Options,
            new FakeTenantProvider { CurrentTenantId = tenant });
        var branch = new Branch { TenantId = tenant, Name = "Kadıköy" };
        var position = new Position { TenantId = tenant, Name = "Barista", HourlyRate = 100 };
        var user = new User { TenantId = tenant, FullName = "Ali", Email = "ali@x.com", PasswordHash = "x", PositionId = position.Id, IsActive = true };
        db.AddRange(branch, position, user);
        await db.SaveChangesAsync();
        return new(db, tenant, user.Id, branch.Id, position.Id, new FakeCurrentUserProvider { CurrentUserId = user.Id });
    }

    private static DateTime Utc(int y, int m, int d, int h = 9) => new(y, m, d, h, 0, 0, DateTimeKind.Utc);

    // hours null = çıkış yapılmamış
    private static async Task<TimeClock> ClockAsync(Ctx c, DateTime checkIn, double? hours, Guid? shiftId = null)
    {
        var t = new TimeClock
        {
            TenantId = c.Tenant, UserId = c.User, BranchId = c.Branch, ShiftId = shiftId,
            CheckInTime = checkIn, CheckOutTime = hours is { } h ? checkIn.AddHours(h) : null, Method = ClockMethod.Manual
        };
        c.Db.TimeClocks.Add(t);
        await c.Db.SaveChangesAsync();
        return t;
    }

    // Pzt 29 Haz – Cmt 4 Tem 2026: 6 gün × 10 saat (2 gün Haziran, 4 gün Temmuz).
    private static async Task SplitWeekAsync(Ctx c)
    {
        for (var i = 0; i < 6; i++) await ClockAsync(c, Utc(2026, 6, 29).AddDays(i), 10);
    }

    private static readonly DateOnly Jun1 = new(2026, 6, 1), Jun30 = new(2026, 6, 30), Jul1 = new(2026, 7, 1), Jul31 = new(2026, 7, 31);
    private static readonly DateOnly SplitMonday = new(2026, 6, 29);

    private static CloseOvertimePeriodHandler Close(Ctx c) => new(c.Db, new OvertimeCalculator(c.Db), c.Cu);

    // ── Bordro: ay sınırı ──

    [Fact]
    public async Task Ay_Sinirinda_Bolunen_Hafta_Fazla_Mesaiyi_Kaybetmez()
    {
        var c = await SetupAsync();
        await SplitWeekAsync(c);
        var calc = new OvertimeCalculator(c.Db);

        var june = await calc.CalculateForUserAsync(c.User, Jun1, Jun30, default);
        var july = await calc.CalculateForUserAsync(c.User, Jul1, Jul31, default);

        Assert.Equal((20m, 0m, 2000m), (june.TotalHours, june.OvertimeHours, june.GrossAmount));
        // Haziran'ın 20 saati eşiği doldurur ama Temmuz'a yazılmaz: 40 saat = 25 normal + 15 fazla.
        Assert.Equal((40m, 25m, 15m, 4750m), (july.TotalHours, july.NormalHours, july.OvertimeHours, july.GrossAmount));
    }

    [Fact]
    public async Task Esik_Ilk_Ayda_Asildiysa_Sonraki_Ayin_Saatlerinin_Hepsi_Fazla_Mesai()
    {
        var c = await SetupAsync();
        // Pzt 27 – Cum 31 Tem: 50 saat; Cmt 1 Ağu: 8 saat.
        for (var i = 0; i < 5; i++) await ClockAsync(c, Utc(2026, 7, 27).AddDays(i), 10);
        await ClockAsync(c, Utc(2026, 8, 1), 8);
        var calc = new OvertimeCalculator(c.Db);

        Assert.Equal(5m, (await calc.CalculateForUserAsync(c.User, Jul1, Jul31, default)).OvertimeHours);
        var aug = await calc.CalculateForUserAsync(c.User, new(2026, 8, 1), new(2026, 8, 31), default);
        Assert.Equal((8m, 0m, 8m), (aug.TotalHours, aug.NormalHours, aug.OvertimeHours));
    }

    [Fact]
    public async Task Bolunen_Haftanin_Onayi_Onceki_Ay_Kapaliyken_Verilebilir()
    {
        var c = await SetupAsync();
        c.Db.OvertimeSettings.Add(new OvertimeSettings { TenantId = c.Tenant, RequireOvertimeApproval = true });
        await SplitWeekAsync(c);
        await Close(c).Handle(new(c.User, Jun1, Jun30), default); // Haziran'da fazla mesai yok → kapanır

        await Assert.ThrowsAsync<InvalidOperationException>(() => Close(c).Handle(new(c.User, Jul1, Jul31), default));
        await new SetOvertimeApprovalHandler(c.Db, c.Cu).Handle(new(c.User, SplitMonday, true), default);
        await Close(c).Handle(new(c.User, Jul1, Jul31), default);

        // Artık haftanın tamamı kapalı → onay geri alınamaz.
        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            new SetOvertimeApprovalHandler(c.Db, c.Cu).Handle(new(c.User, SplitMonday, false), default));
    }

    [Fact]
    public async Task Sonraki_Kapali_Donemi_Etkileyen_Gun_Degistirilemez()
    {
        var c = await SetupAsync();
        await SplitWeekAsync(c);
        await Close(c).Handle(new(c.User, Jul1, Jul31), default); // Haziran açık, Temmuz kapalı
        var june30 = await c.Db.TimeClocks.FirstAsync(t => t.CheckInTime == Utc(2026, 6, 30));

        var ex = await Assert.ThrowsAsync<InvalidOperationException>(() =>
            new ApproveTimeClockHandler(c.Db, c.Cu).Handle(new(june30.Id, true, false), default));
        Assert.Contains("01.07", ex.Message);
    }

    // ── Bordro: kapanış korumaları ──

    [Fact]
    public async Task Cikisi_Girilmemis_Kayit_Varken_Donem_Kapanmaz()
    {
        var c = await SetupAsync();
        await ClockAsync(c, Utc(2026, 6, 2), 8);
        await ClockAsync(c, Utc(2026, 6, 3), null);

        var ex = await Assert.ThrowsAsync<InvalidOperationException>(() => Close(c).Handle(new(c.User, Jun1, Jun30), default));
        Assert.Contains("03.06", ex.Message);
        Assert.Empty(await c.Db.OvertimeRecords.ToListAsync());
    }

    [Fact]
    public async Task Kapali_Donemle_Cakisan_Donem_Kapanmaz_Bitisik_Donem_Kapanir()
    {
        var c = await SetupAsync();
        await Close(c).Handle(new(c.User, Jun1, Jun30), default);

        await Assert.ThrowsAsync<InvalidOperationException>(() => Close(c).Handle(new(c.User, Jun1, new(2026, 6, 15)), default));
        await Close(c).Handle(new(c.User, Jul1, Jul31), default);
        Assert.Equal(2, await c.Db.OvertimeRecords.CountAsync());
    }

    // ── Pozisyonla ücret değiştirme ──

    [Fact]
    public async Task Yonetici_Ucreti_Farkli_Pozisyona_Geciremez_Sahip_Gecirir()
    {
        var c = await SetupAsync();
        var expensive = new Position { TenantId = c.Tenant, Name = "Müdür", HourlyRate = 500 };
        var same = new Position { TenantId = c.Tenant, Name = "Kasiyer", HourlyRate = 100 };
        c.Db.Positions.AddRange(expensive, same);
        await c.Db.SaveChangesAsync();
        var handler = new ChangeStaffPositionHandler(c.Db);

        await Assert.ThrowsAsync<ForbiddenAccessException>(() => handler.Handle(new(c.User, expensive.Id, CanSetRate: false), default));
        await Assert.ThrowsAsync<ForbiddenAccessException>(() => handler.Handle(new(c.User, null, CanSetRate: false), default));
        Assert.Equal(c.Position, (await c.Db.Users.FirstAsync()).PositionId);

        await handler.Handle(new(c.User, same.Id, CanSetRate: false), default); // ücret aynı → serbest
        await handler.Handle(new(c.User, expensive.Id, CanSetRate: true), default);
        Assert.Equal(expensive.Id, (await c.Db.Users.FirstAsync()).PositionId);
    }

    [Fact]
    public async Task Kisiye_Ozel_Ucreti_Olanin_Pozisyonunu_Yonetici_Degistirebilir()
    {
        var c = await SetupAsync();
        var other = new Position { TenantId = c.Tenant, Name = "Müdür", HourlyRate = 500 };
        c.Db.Positions.Add(other);
        (await c.Db.Users.FirstAsync()).HourlyRateOverride = 120;
        await c.Db.SaveChangesAsync();

        await new ChangeStaffPositionHandler(c.Db).Handle(new(c.User, other.Id, CanSetRate: false), default);
        Assert.Equal(other.Id, (await c.Db.Users.FirstAsync()).PositionId);
    }

    // ── Girişin doğru vardiyaya bağlanması ──

    private static async Task<ShiftEntity> ShiftAsync(Ctx c, double startsIn, double endsIn, ShiftStatus status = ShiftStatus.Published)
    {
        var now = BusinessTime.Now();
        var s = new ShiftEntity
        {
            TenantId = c.Tenant, UserId = c.User, BranchId = c.Branch, PositionId = c.Position,
            StartTime = now.AddHours(startsIn), EndTime = now.AddHours(endsIn), Status = status
        };
        c.Db.Shifts.Add(s);
        await c.Db.SaveChangesAsync();
        return s;
    }

    private static async Task<(bool IsLate, Guid? ShiftId)> ClockInAsync(Ctx c)
    {
        var r = await new ClockInHandler(c.Db, c.Cu, new FakeClockQrService()).Handle(new(c.Branch, ClockMethod.QR, "ok"), default);
        return (r.IsLate, (await c.Db.TimeClocks.FirstAsync(t => t.CheckOutTime == null)).ShiftId);
    }

    [Fact]
    public async Task Aksam_Girisi_Bitmis_Sabah_Vardiyasina_Baglanmaz()
    {
        var c = await SetupAsync();
        await ShiftAsync(c, -8, -4);
        var evening = await ShiftAsync(c, 0.1, 4);
        Assert.Equal((false, evening.Id), await ClockInAsync(c));
    }

    [Fact]
    public async Task Ardisik_Vardiyada_Erken_Gelen_Siradaki_Vardiyaya_Baglanir()
    {
        var c = await SetupAsync();
        await ShiftAsync(c, -3.9, 0.1);
        var next = await ShiftAsync(c, 0.1, 4);
        Assert.Equal((false, next.Id), await ClockInAsync(c));
    }

    [Fact]
    public async Task Suren_Vardiyaya_Gec_Gelen_Uzaktaki_Vardiyaya_Kaymaz()
    {
        var c = await SetupAsync();
        var current = await ShiftAsync(c, -5, 3);
        await ShiftAsync(c, 3, 8);
        Assert.Equal((true, current.Id), await ClockInAsync(c));
    }

    [Theory]
    [InlineData(ShiftStatus.Filled)]      // havuzdan alındı
    [InlineData(ShiftStatus.UpForGrabs)]  // havuza sunuldu, kimse almadı
    public async Task Havuz_Vardiyasina_Gec_Giris_Yakalanir(ShiftStatus status)
    {
        var c = await SetupAsync();
        var shift = await ShiftAsync(c, -1, 5, status);
        Assert.Equal((true, shift.Id), await ClockInAsync(c));
    }

    [Fact]
    public async Task Ayni_Vardiyaya_Mola_Donusu_Gec_Sayilmaz()
    {
        var c = await SetupAsync();
        var shift = await ShiftAsync(c, -4, 4);
        await ClockAsync(c, shift.StartTime, 3, shift.Id);
        Assert.Equal((false, shift.Id), await ClockInAsync(c));
    }

    // Puantaj ay ay yüklenir; çıkışı unutulmuş eski kayıt yine de listede kalmalı.
    [Fact]
    public async Task Ay_Araligi_Acik_Eski_Kaydi_Disarida_Birakmaz()
    {
        var c = await SetupAsync();
        TimeClock At(int month, DateTime? end) => new() { TenantId = c.Tenant, UserId = c.User, BranchId = c.Branch, CheckInTime = new DateTime(2031, month, 5, 9, 0, 0, DateTimeKind.Utc), CheckOutTime = end };
        var (closed, open, current) = (At(1, new DateTime(2031, 1, 5, 17, 0, 0, DateTimeKind.Utc)), At(2, null), At(3, null));
        c.Db.TimeClocks.AddRange(closed, open, current);
        await c.Db.SaveChangesAsync();
        async Task<Guid[]> Ids(bool withOpen) => (await new Shift.Application.Features.TimeClocks.List.ListTimeClocksHandler(c.Db, c.Cu)
            .Handle(new(false, c.Branch, new DateTime(2031, 3, 1, 0, 0, 0, DateTimeKind.Utc), null, withOpen), default)).Select(r => r.Id).ToArray();
        Assert.Equal([current.Id], await Ids(false));
        Assert.Equal([current.Id, open.Id], await Ids(true));
    }

    // ── Oturum ──

    private static async Task AddSessionAsync(Ctx c, string raw)
    {
        c.Db.RefreshTokens.Add(new RefreshToken { TenantId = c.Tenant, UserId = c.User, TokenHash = TokenHasher.Hash(raw), ExpiresAt = DateTime.UtcNow.AddDays(7) });
        await c.Db.SaveChangesAsync();
    }

    private static Task<RefreshResult> RefreshAsync(Ctx c, string raw) => new RefreshHandler(c.Db, new FakeJwtTokenGenerator()).Handle(new(raw), default);

    [Fact]
    public async Task Pasiflestirilen_Personel_Oturumunu_Yenileyemez()
    {
        var c = await SetupAsync();
        await AddSessionAsync(c, "a");
        await AddSessionAsync(c, "b");
        await RefreshAsync(c, "b"); // yeni değiştirilmiş token'ın toleransı da kapanmalı
        c.Db.PushSubscriptions.Add(new() { TenantId = c.Tenant, UserId = c.User, Endpoint = "https://push.example/1", P256dh = "p", Auth = "a" });
        c.Db.PushSubscriptions.Add(new() { TenantId = c.Tenant, UserId = Guid.NewGuid(), Endpoint = "https://push.example/2", P256dh = "p", Auth = "a" });
        await c.Db.SaveChangesAsync();

        await new DeactivateStaffHandler(c.Db, new FakeCurrentUserProvider { CurrentUserId = Guid.NewGuid() }).Handle(new(c.User), default);

        Assert.All(await c.Db.RefreshTokens.ToListAsync(), t => Assert.True(t.IsRevoked && t.RotatedAt == null));
        // Telefonuna bildirim gitmez, başkasınınki durur.
        Assert.Equal("https://push.example/2", (await c.Db.PushSubscriptions.SingleAsync()).Endpoint);
        await Assert.ThrowsAsync<UnauthorizedAccessException>(() => RefreshAsync(c, "a"));
        await Assert.ThrowsAsync<UnauthorizedAccessException>(() => RefreshAsync(c, "b"));
    }

    [Fact]
    public async Task Pasif_Kullanicinin_Gecerli_Tokeni_Bile_Yenilenmez()
    {
        var c = await SetupAsync();
        await AddSessionAsync(c, "a");
        (await c.Db.Users.FirstAsync()).IsActive = false;
        await c.Db.SaveChangesAsync();
        await Assert.ThrowsAsync<UnauthorizedAccessException>(() => RefreshAsync(c, "a"));
    }

    [Fact]
    public async Task Eszamanli_Yenileme_Kabul_Edilir_Sure_Gecince_Reddedilir()
    {
        var c = await SetupAsync();
        await AddSessionAsync(c, "a");
        await RefreshAsync(c, "a");
        await RefreshAsync(c, "a"); // ikinci sekme

        var stored = await c.Db.RefreshTokens.FirstAsync(t => t.TokenHash == TokenHasher.Hash("a"));
        stored.RotatedAt = DateTime.UtcNow - RefreshHandler.RotationGrace - TimeSpan.FromSeconds(1);
        await c.Db.SaveChangesAsync();
        await Assert.ThrowsAsync<UnauthorizedAccessException>(() => RefreshAsync(c, "a"));
    }

    [Fact]
    public async Task Eski_Token_Yeniden_Gelince_O_Oturum_Kapanir_Diger_Cihaz_Acik_Kalir()
    {
        var c = await SetupAsync();
        await AddSessionAsync(c, "telefon");
        await AddSessionAsync(c, "bilgisayar");
        var next = await RefreshAsync(c, "telefon");
        var old = await c.Db.RefreshTokens.FirstAsync(t => t.TokenHash == TokenHasher.Hash("telefon"));
        old.RotatedAt = DateTime.UtcNow - RefreshHandler.RotationGrace - TimeSpan.FromSeconds(1);
        await c.Db.SaveChangesAsync();

        await Assert.ThrowsAsync<UnauthorizedAccessException>(() => RefreshAsync(c, "telefon"));

        await Assert.ThrowsAsync<UnauthorizedAccessException>(() => RefreshAsync(c, next.RefreshToken));
        await RefreshAsync(c, "bilgisayar");
    }

    [Fact]
    public async Task Cikis_Yapinca_Token_Iptal_Olur()
    {
        var c = await SetupAsync();
        await AddSessionAsync(c, "a");
        await new LogoutHandler(c.Db).Handle(new("a"), default);
        await new LogoutHandler(c.Db).Handle(new("bilinmeyen"), default); // sessiz
        await Assert.ThrowsAsync<UnauthorizedAccessException>(() => RefreshAsync(c, "a"));
    }

    // ── Giriş sınırı anahtarı ──

    [Theory]
    [InlineData("127.0.0.1", null, null, "203.0.113.7")]          // geliştirme: aynı makine
    [InlineData("198.51.100.1", null, null, "198.51.100.1")]       // sır yok, uzak: başlık yok sayılır
    [InlineData("198.51.100.1", "sir", "sir", "203.0.113.7")]      // canlı: sır doğru
    [InlineData("198.51.100.1", "sir", "yanlis", "198.51.100.1")]  // canlı: sahte başlık
    [InlineData("127.0.0.1", "sir", null, "127.0.0.1")]            // sır tanımlıysa aynı makine de yetmez
    public void Istemci_IPsi_Yalniz_Guvenilen_Cagirandan_Alinir(string remote, string? configured, string? sent, string expected)
    {
        var ctx = new DefaultHttpContext();
        ctx.Connection.RemoteIpAddress = IPAddress.Parse(remote);
        ctx.Request.Headers[ClientIpResolver.ClientIpHeader] = "203.0.113.7";
        if (sent is not null) ctx.Request.Headers[ClientIpResolver.SecretHeader] = sent;
        Assert.Equal(expected, ClientIpResolver.Resolve(ctx, configured));
    }

    // ── Davet e-postası ──

    [Fact]
    public async Task Davet_Kendi_Isletmesinin_Adini_Tasir_Ve_Html_Kacislidir()
    {
        var c = await SetupAsync();
        c.Db.Tenants.Add(new Tenant { Name = "Başka İşletme" });
        c.Db.Tenants.Add(new Tenant { Id = c.Tenant, Name = "Bizim <b>Kafe</b>" });
        c.Db.Roles.Add(new Role { Type = RoleType.Staff, Name = "Personel" });
        await c.Db.SaveChangesAsync();
        var mail = new FakeEmailSender();

        await new CreateStaffHandler(c.Db, new InvitationService(c.Db, mail, new AppUrlOptions("http://x")))
            .Handle(new("<a href=x>Ali</a>", "z@x.com", RoleType.Staff, [c.Branch], null), default);

        var sent = Assert.Single(mail.Sent);
        Assert.StartsWith("Bizim", sent.Subject);
        Assert.DoesNotContain("Başka", sent.HtmlBody);
        Assert.DoesNotContain("<a href=x>", sent.HtmlBody);
        Assert.DoesNotContain("<b>Kafe", sent.HtmlBody);
    }
}
