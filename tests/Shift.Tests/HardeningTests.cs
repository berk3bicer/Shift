using System.Security.Claims;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Shift.API.Controllers;
using Shift.API.RateLimiting;
using Shift.Application.Common;
using Shift.Application.Common.Services;
using Shift.Application.Features.Attachments;
using Shift.Application.Features.Attachments.Confirm;
using Shift.Application.Features.Auth.ForgotPassword;
using Shift.Application.Features.Auth.Register;
using Shift.Application.Features.Auth.ResendVerification;
using Shift.Application.Features.Staff.Bulk;
using Shift.Application.Features.Staff.Create;
using Shift.Application.Features.Staff.Erase;
using Shift.Application.Features.Staff.ResendInvite;
using Shift.Domain.Entities;
using Shift.Infrastructure.Background;
using Shift.Infrastructure.Persistence;
using Shift.Infrastructure.Storage;

namespace Shift.Tests;

// Kötüye kullanıma karşı sınırlar: e-posta yağdırma, diski doldurma, sunucuyu isteğe boğma.
public class HardeningTests
{
    private static readonly AppUrlOptions Url = new("http://localhost:3000");

    private static ShiftDbContext Db(Guid? tenantId, string? name = null)
        => new(new DbContextOptionsBuilder<ShiftDbContext>().UseInMemoryDatabase(name ?? Guid.NewGuid().ToString()).Options,
            new FakeTenantProvider { CurrentTenantId = tenantId });

    private static async Task<(ShiftDbContext Db, User User, Branch Branch, string Name)> SetupAsync(bool active = true)
    {
        var (tenantId, name) = (Guid.NewGuid(), Guid.NewGuid().ToString());
        var db = Db(tenantId, name);
        db.Tenants.Add(new Tenant { Id = tenantId, Name = "Kafe" });
        db.Roles.Add(new Role { Id = Guid.NewGuid(), Type = RoleType.Staff, Name = "Personel" });
        var branch = new Branch { Name = "Merkez" };
        var user = new User { FullName = "Ayşe", Email = "ayse@x.com", PasswordHash = active ? "x" : "", IsActive = active };
        db.AddRange(branch, user);
        await db.SaveChangesAsync();
        return (db, user, branch, name);
    }

    // ── Bağlantı e-postaları ──

    [Theory]
    [InlineData(true)]
    [InlineData(false)] // daveti kabul etmemiş: sıfırlama yerine davet gider, sınır aynı
    public async Task Sifremi_Unuttum_Bir_Kisiye_Saatte_Uc_Kez_Gider_Cevap_Degismez(bool active)
    {
        var (seed, user, _, name) = await SetupAsync(active);
        var email = new FakeEmailSender();
        using var db = Db(null, name); // oturumsuz uç
        var handler = new ForgotPasswordHandler(db, email, Url, new InvitationService(db, email, Url));

        for (var i = 0; i < 6; i++) await handler.Handle(new ForgotPasswordCommand("ayse@x.com"), default);
        Assert.Equal(LinkMailLimit.PerPersonPerHour, email.Sent.Count);
        // Son giden bağlantı geçerli kalır: sınır kimseyi hesabının dışında bırakmaz.
        Assert.Single(await seed.OneTimeTokens.AsNoTracking().ToListAsync(), t => t.IsActive);

        foreach (var t in await db.OneTimeTokens.IgnoreQueryFilters().ToListAsync()) t.CreatedAt = DateTime.UtcNow.AddMinutes(-61);
        await db.SaveChangesAsync();
        await handler.Handle(new ForgotPasswordCommand("ayse@x.com"), default);
        Assert.Equal(LinkMailLimit.PerPersonPerHour + 1, email.Sent.Count);
    }

    [Fact]
    public async Task Davet_Ve_Dogrulama_Tekrari_Da_Ayni_Sinirda()
    {
        var (db, user, _, _) = await SetupAsync(active: false);
        var email = new FakeEmailSender();
        var resend = new ResendInviteHandler(db, new InvitationService(db, email, Url));
        for (var i = 0; i < 3; i++) await resend.Handle(new(user.Id), default);
        await Assert.ThrowsAsync<InvalidOperationException>(() => resend.Handle(new(user.Id), default));

        var verify = new ResendVerificationHandler(db, new FakeCurrentUserProvider { CurrentUserId = user.Id }, new EmailVerificationService(db, email, Url));
        await Assert.ThrowsAsync<InvalidOperationException>(() => verify.Handle(new(), default));
        Assert.Equal(3, email.Sent.Count);
    }

    [Fact]
    public async Task Gunluk_Davet_Siniri_Asilinca_Kimse_Eklenmez()
    {
        var (db, user, branch, _) = await SetupAsync();
        for (var i = 0; i < LinkMailLimit.InvitesPerBusinessPerDay - 1; i++)
            db.OneTimeTokens.Add(new OneTimeToken { UserId = user.Id, TokenHash = $"{i}", Purpose = TokenPurpose.Invite, ExpiresAt = DateTime.UtcNow });
        await db.SaveChangesAsync();
        var email = new FakeEmailSender();
        var invites = new InvitationService(db, email, Url);

        await Assert.ThrowsAsync<InvalidOperationException>(() => new InviteStaffListHandler(db, invites)
            .Handle(new(branch.Id, [new("A", "a@x.com", null), new("B", "b@x.com", null)]), default));
        Assert.Empty(email.Sent);
        db.ChangeTracker.Clear();
        Assert.Equal(1, await db.Users.CountAsync());

        await new CreateStaffHandler(db, invites).Handle(new("C", "c@x.com", RoleType.Staff, [branch.Id], null), default); // 200.
        db.ChangeTracker.Clear();
        await Assert.ThrowsAsync<InvalidOperationException>(() => new CreateStaffHandler(db, invites)
            .Handle(new("D", "d@x.com", RoleType.Staff, [branch.Id], null), default));
        Assert.Single(email.Sent);
    }

    // Kayıt olan kişi adına bağlantı yazıp bizim adresimizden yabancılara gönderemez.
    [Theory]
    [InlineData("Ödül kazandın https://kotu.com/al", "Ödül kazandın https kotu. com/al")]
    [InlineData("www.kotu.com", "www. kotu. com")]
    [InlineData("Kahve\r\nBcc: x", "Kahve Bcc: x")]
    [InlineData("Moda Kahve Ltd. Şti.", "Moda Kahve Ltd. Şti.")]
    public void Epostadaki_Ad_Baglanti_Tasimaz(string given, string shown) => Assert.Equal(shown, EmailText.Name(given));

    [Fact]
    public async Task Davet_Epostasinda_Isletme_Adi_Baglanti_Olmaz()
    {
        var (db, _, branch, _) = await SetupAsync();
        (await db.Tenants.SingleAsync()).Name = "Hesabın kapanıyor: https://kotu.com";
        await db.SaveChangesAsync();
        var email = new FakeEmailSender();
        await new CreateStaffHandler(db, new InvitationService(db, email, Url)).Handle(new("https://kotu.com", "a@x.com", RoleType.Staff, [branch.Id], null), default);
        var sent = Assert.Single(email.Sent);
        Assert.DoesNotContain("kotu.com", sent.Subject + sent.HtmlBody);
    }

    [Theory]
    [InlineData("ayse.yilmaz+is@kafe.com.tr", true)]
    [InlineData(" Ayse@Kafe.com ", true)]
    [InlineData("ayşe@kafe.com", false)]
    [InlineData("a@b.com, c@d.com", false)]
    [InlineData("\"Ad\" <a@b.com>", false)]
    [InlineData("a@b", false)]
    public void Eposta_Adresi_Tek_Ve_Duz_Olmali(string email, bool ok) => Assert.Equal(ok, EmailText.IsValid(email));

    [Fact]
    public void Sifre_72_Karakterden_Uzun_Olamaz()
    {
        RegisterCommand Command(int length) => new("Kafe", 0, "Ad", "a@b.com", string.Join("", Enumerable.Range(0, length).Select(i => (char)('a' + i % 26))), KvkkText.Version, TermsAccepted: true);
        Assert.True(new RegisterValidator().Validate(Command(72)).IsValid);
        Assert.False(new RegisterValidator().Validate(Command(73)).IsValid);
    }

    // ── Fotoğraf ──

    [Fact]
    public async Task Fotograf_Olmayan_Dosya_Ve_Dolu_Disk_Kabul_Edilmez()
    {
        var dir = Directory.CreateTempSubdirectory("shift-test-").FullName;
        try
        {
            var options = new FileStorageOptions { LocalBasePath = dir };
            var files = new LocalFileStorage(Options.Create(options));
            await Assert.ThrowsAsync<InvalidOperationException>(() => files.SaveAsync("task/a.jpg", new MemoryStream("<html><script>"u8.ToArray()), default));
            await Assert.ThrowsAsync<InvalidOperationException>(() => files.SaveAsync("task/a.jpg", new MemoryStream(), default));
            options.MinFreeGb = 1_000_000;
            await Assert.ThrowsAsync<IOException>(() => files.SaveAsync("task/a.jpg", AttachmentTests.Jpeg(1), default));
            Assert.Empty(Directory.GetFiles(dir, "*", SearchOption.AllDirectories));
        }
        finally { Directory.Delete(dir, true); }
    }

    [Theory]
    [InlineData("FFD8FFE000104A4649460001", true)]  // JPEG
    [InlineData("89504E470D0A1A0A0000000D", true)]  // PNG
    [InlineData("474946383961010001000000", true)]  // GIF
    [InlineData("524946460000000057454250", true)]  // WebP
    [InlineData("000000186674797068656963", true)]  // HEIC
    [InlineData("524946460000000057415645", false)] // WAV
    [InlineData("255044462D312E340A000000", false)] // PDF
    [InlineData("4D5A90000300000004000000", false)] // EXE
    public void Fotograf_Ilk_Baytlarindan_Taninir(string hex, bool ok) => Assert.Equal(ok, PhotoRules.LooksLikePhoto(Convert.FromHexString(hex)));

    [Fact]
    public async Task Bir_Goreve_Sinirli_Sayida_Fotograf_Eklenir()
    {
        var (db, user, branch, _) = await SetupAsync();
        var task = new TaskItem { BranchId = branch.Id, Title = "G" };
        db.Tasks.Add(task);
        for (var i = 0; i < PhotoRules.MaxPerRecord; i++)
            db.Attachments.Add(new Attachment { OwnerType = AttachmentOwnerType.Task, OwnerId = task.Id, StorageKey = $"{i}" });
        await db.SaveChangesAsync();
        await Assert.ThrowsAsync<InvalidOperationException>(() => new ConfirmAttachmentHandler(db, new FakeCurrentUserProvider { CurrentUserId = user.Id })
            .Handle(new(AttachmentOwnerType.Task, task.Id, $"task/{task.Id:N}/{Guid.NewGuid():N}.jpg", null, null), default));
    }

    // Yalnız eski ve kaydı olmayan dosya silinir; başka işletmenin kayıtlı fotoğrafı durur.
    [Fact]
    public async Task Temizlik_Yalniz_Kaydi_Olmayan_Eski_Dosyayi_Siler()
    {
        var dir = Directory.CreateTempSubdirectory("shift-test-").FullName;
        try
        {
            var files = new LocalFileStorage(Options.Create(new FileStorageOptions { LocalBasePath = dir }));
            foreach (var key in new[] { "task/x/kayitli.jpg", "task/x/sahipsiz.jpg", "task/x/yeni.jpg" })
                await files.SaveAsync(key, AttachmentTests.Jpeg(1), default);
            foreach (var old in new[] { "kayitli.jpg", "sahipsiz.jpg" })
                File.SetLastWriteTimeUtc(Path.Combine(dir, "task/x", old), DateTime.UtcNow.AddDays(-8));
            var (seed, _, _, name) = await SetupAsync();
            seed.Attachments.Add(new Attachment { OwnerType = AttachmentOwnerType.Task, OwnerId = Guid.NewGuid(), StorageKey = "task/x/kayitli.jpg" });
            await seed.SaveChangesAsync();

            using var db = Db(null, name); // arka plan işi: oturum yok
            Assert.Equal(1, await new PhotoCleanup(db, files).RunAsync(DateTime.UtcNow, default));
            Assert.Equal(["kayitli.jpg", "yeni.jpg"], Directory.GetFiles(Path.Combine(dir, "task/x")).Select(Path.GetFileName).Order());
        }
        finally { Directory.Delete(dir, true); }
    }

    // ── İstek sınırları ──

    [Fact]
    public async Task Yukleme_Hakki_Kisi_Basina_Sinirli_Baskasini_Etkilemez()
    {
        var filter = new UploadLimitFilter();
        async Task<int?> TryAsync(string userId)
        {
            var http = new DefaultHttpContext { User = new ClaimsPrincipal(new ClaimsIdentity([new("userId", userId), new("tenantId", "t")])) };
            var action = new ActionContext(http, new(), new());
            var context = new ActionExecutingContext(action, [], new Dictionary<string, object?>(), new object());
            await filter.OnActionExecutionAsync(context, () => Task.FromResult(new ActionExecutedContext(action, [], new object())));
            return (context.Result as ObjectResult)?.StatusCode;
        }
        for (var i = 0; i < UploadLimitFilter.PerPersonPerHour; i++) Assert.Null(await TryAsync("a"));
        Assert.Equal(429, await TryAsync("a"));
        Assert.Null(await TryAsync("b"));
        Assert.Contains(typeof(AttachmentsController).GetMethod(nameof(AttachmentsController.UploadUrl))!.GetCustomAttributes(false), a => a is ServiceFilterAttribute<UploadLimitFilter>);
    }

    [Fact]
    public void Genel_Sinir_Oturum_Basina_Panel_Sunucusunun_Kendisi_Sayilmaz()
    {
        Assert.Null(ApiFlood.Key(Request("127.0.0.1"), null));
        Assert.Null(ApiFlood.Key(Request("::1"), null));
        Assert.Equal("ip|203.0.113.5", ApiFlood.Key(Request("127.0.0.1", client: "203.0.113.5"), null));
        Assert.Equal(ApiFlood.Key(Request("127.0.0.1", "Bearer a"), null), ApiFlood.Key(Request("127.0.0.1", "Bearer a", "203.0.113.5"), null));
        Assert.NotEqual(ApiFlood.Key(Request("127.0.0.1", "Bearer a"), null), ApiFlood.Key(Request("127.0.0.1", "Bearer b"), null));
    }

    // Aynı anda gelen fazlası reddedilmez, sırada bekler; başka oturum beklemez.
    [Fact]
    public async Task Tek_Oturum_Ayni_Anda_Sinirli_Istek_Calistirir()
    {
        await using var limiter = ApiFlood.Create(null);
        var running = new List<System.Threading.RateLimiting.RateLimitLease>();
        for (var i = 0; i < ApiFlood.AtOnce; i++) running.Add(await limiter.AcquireAsync(Request("127.0.0.1", "Bearer a")));
        Assert.All(running, l => Assert.True(l.IsAcquired));

        var waiting = limiter.AcquireAsync(Request("127.0.0.1", "Bearer a")).AsTask();
        Assert.False(waiting.IsCompleted);
        Assert.True((await limiter.AcquireAsync(Request("127.0.0.1", "Bearer b"))).IsAcquired);
        running[0].Dispose();
        Assert.True((await waiting.WaitAsync(TimeSpan.FromSeconds(5))).IsAcquired);
    }

    private static DefaultHttpContext Request(string ip, string? auth = null, string? client = null)
    {
        var http = new DefaultHttpContext();
        http.Connection.RemoteIpAddress = System.Net.IPAddress.Parse(ip);
        if (auth is not null) http.Request.Headers.Authorization = auth;
        if (client is not null) http.Request.Headers[ClientIpResolver.ClientIpHeader] = client;
        return http;
    }

    // Kişi silinince görev cevabı ve kontrol listesi notu da gider.
    [Fact]
    public async Task Silinen_Kisinin_Cevabi_Ve_Notu_Kalmaz()
    {
        var (db, user, branch, _) = await SetupAsync(active: false);
        db.Tasks.Add(new TaskItem { BranchId = branch.Id, Title = "G", Reply = "Annem hasta", ReplyByUserId = user.Id });
        db.ChecklistRuns.Add(new ChecklistRun
        {
            BranchId = branch.Id, ChecklistId = Guid.NewGuid(), ChecklistName = "Açılış", RunDate = new DateOnly(2026, 12, 24),
            Items = { new ChecklistRunItem { Text = "M", Comment = "Not", CommentByUserId = user.Id } }
        });
        await db.SaveChangesAsync();
        await new EraseStaffHandler(db, new FakeCurrentUserProvider { CurrentUserId = Guid.NewGuid() }).Handle(new(user.Id), default);
        Assert.Null((await db.Tasks.SingleAsync()).Reply);
        Assert.Null((await db.ChecklistRuns.Include(r => r.Items).SingleAsync()).Items.Single().Comment);
    }
}
