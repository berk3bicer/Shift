using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Shift.Application.Features.Attachments.Confirm;
using Shift.Application.Features.Attachments.List;
using Shift.Application.Features.Attachments.UploadUrl;
using Shift.Domain.Entities;
using Shift.Infrastructure.Persistence;
using Shift.Infrastructure.Storage;

namespace Shift.Tests;

// Fotoğraf/dosya iliştirme: presigned URL üretimi (owner doğrulama + key prefiks),
// Confirm (kayıt + token yükleyen + key sahip eşleşmesi), List (indirme URL'leri).
public class AttachmentTests
{
    private static async Task<(ShiftDbContext db, Guid tenantId, Guid branchId, Guid staffId)>
        SetupAsync()
    {
        var tenantId = Guid.NewGuid();
        var tenantProvider = new FakeTenantProvider { CurrentTenantId = tenantId };
        var options = new DbContextOptionsBuilder<ShiftDbContext>()
            .UseInMemoryDatabase(databaseName: Guid.NewGuid().ToString())
            .Options;
        var db = new ShiftDbContext(options, tenantProvider);

        var branch = new Branch { TenantId = tenantId, Name = "Sube" };
        var staff = new User { TenantId = tenantId, FullName = "Personel", Email = "p@x.com", PasswordHash = "x" };
        db.Branches.Add(branch);
        db.Users.Add(staff);
        await db.SaveChangesAsync();
        return (db, tenantId, branch.Id, staff.Id);
    }

    private static async Task<Guid> AddTaskAsync(ShiftDbContext db, Guid tenantId, Guid branchId)
    {
        var task = new TaskItem
        {
            TenantId = tenantId,
            BranchId = branchId,
            Title = "Gorev",
            Category = TaskCategory.Cleaning,
            Status = TaskItemStatus.Done
        };
        db.Tasks.Add(task);
        await db.SaveChangesAsync();
        return task.Id;
    }

    internal static MemoryStream Jpeg(byte last) => new([0xFF, 0xD8, 0xFF, 0xE0, 0, 0, 0, 0, 0, 0, 0, 0, last]);

    private static CreateUploadUrlHandler UploadHandler(ShiftDbContext db)
        => new(db, new FakeFileStorage());

    private static ConfirmAttachmentHandler ConfirmHandler(ShiftDbContext db, Guid actorId)
        => new(db, new FakeCurrentUserProvider { CurrentUserId = actorId });

    // ── 1) UploadUrl: geçerli görev → key sahip prefiksini taşır, URL üretilir ──
    [Fact]
    public async Task UploadUrl_Gecerli_Owner_Key_Ve_Url_Uretir()
    {
        var (db, tenantId, branchId, _) = await SetupAsync();
        var taskId = await AddTaskAsync(db, tenantId, branchId);

        var result = await UploadHandler(db).Handle(
            new CreateUploadUrlCommand(AttachmentOwnerType.Task, taskId, "image/jpeg", "kanit.jpg"),
            CancellationToken.None);

        Assert.StartsWith($"task/{taskId:N}/", result.Key);   // sahip prefiksi
        Assert.EndsWith(".jpg", result.Key);                  // uzantı korundu
        Assert.Equal("PUT", result.Method);
        Assert.Contains(result.Key, result.UploadUrl);
    }

    // ── 2) UploadUrl: olmayan owner → reddedilir ──
    [Fact]
    public async Task UploadUrl_Gecersiz_Owner_Reddedilir()
    {
        var (db, _, _, _) = await SetupAsync();
        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            UploadHandler(db).Handle(
                new CreateUploadUrlCommand(AttachmentOwnerType.Task, Guid.NewGuid(), "image/jpeg", "x.jpg"),
                CancellationToken.None));
    }

    // ── Görev panosu son fotoğrafı döner (sayfa yenilenince kaybolmaz) ──
    [Fact]
    public async Task Gorev_Listesi_Son_Fotografi_Dondurur()
    {
        var (db, tenantId, branchId, _) = await SetupAsync();
        var withPhoto = await AddTaskAsync(db, tenantId, branchId);
        var without = await AddTaskAsync(db, tenantId, branchId);
        var old = new Attachment { OwnerType = AttachmentOwnerType.Task, OwnerId = withPhoto, StorageKey = "task/eski.jpg" };
        var last = new Attachment { OwnerType = AttachmentOwnerType.Task, OwnerId = withPhoto, StorageKey = "task/yeni.jpg" };
        old.CreatedAt = DateTime.UtcNow.AddMinutes(-5);
        db.Attachments.AddRange(last, old);
        await db.SaveChangesAsync();

        var tasks = await new Shift.Application.Features.Tasks.List.ListTasksHandler(db, new FakeFileStorage()).Handle(new(branchId, null, null), default);
        Assert.Equal("https://fake/download/task/yeni.jpg", tasks.Single(t => t.Id == withPhoto).PhotoUrl);
        Assert.Null(tasks.Single(t => t.Id == without).PhotoUrl);
    }

    // ── Yalnız fotoğraf; uzantı istemcinin adından değil türden gelir ──
    [Theory]
    [InlineData("image/heic", "IMG_1.HEIC", ".heic")]
    [InlineData("", "foto.JPEG", ".jpg")]
    [InlineData("image/png", "sahte.html", ".png")]
    [InlineData("text/html", "kotu.html", null)]
    [InlineData("image/svg+xml", "kotu.svg", null)]
    public async Task UploadUrl_Yalniz_Fotograf(string type, string name, string? ext)
    {
        var (db, tenantId, branchId, _) = await SetupAsync();
        var taskId = await AddTaskAsync(db, tenantId, branchId);
        var run = () => UploadHandler(db).Handle(new CreateUploadUrlCommand(AttachmentOwnerType.Task, taskId, type, name), default);
        if (ext is null) await Assert.ThrowsAsync<InvalidOperationException>(run);
        else Assert.EndsWith(ext, (await run()).Key);
    }

    // ── Görme bağlantısı yazmaya yaramaz, yazılmış fotoğrafın üstüne yazılmaz ──
    [Fact]
    public async Task Gorme_Baglantisi_Yazamaz_Ve_Fotograf_Degistirilemez()
    {
        var dir = Path.Combine(Path.GetTempPath(), $"shift-test-{Guid.NewGuid():N}");
        try
        {
            var storage = new LocalFileStorage(Options.Create(new FileStorageOptions { LocalBasePath = dir }));
            var view = System.Web.HttpUtility.ParseQueryString(new Uri(await storage.CreateDownloadUrlAsync("task/a.jpg", default)).Query);
            var (exp, sig) = (long.Parse(view["exp"]!), view["sig"]!);
            Assert.True(storage.ValidateSignature("GET", "task/a.jpg", exp, sig));
            Assert.False(storage.ValidateSignature("PUT", "task/a.jpg", exp, sig));

            Assert.True(await storage.SaveAsync("task/a.jpg", Jpeg(1), default));
            Assert.False(await storage.SaveAsync("task/a.jpg", Jpeg(2), default));
            Assert.Equal(Jpeg(1).ToArray(), await File.ReadAllBytesAsync(Path.Combine(dir, "task/a.jpg")));
            Assert.Single(Directory.GetFiles(dir, "*", SearchOption.AllDirectories));
        }
        finally { if (Directory.Exists(dir)) Directory.Delete(dir, true); }
    }

    // ── 3) Confirm: kayıt oluşur, yükleyen token'dan damgalanır ──
    [Fact]
    public async Task Confirm_Kayit_Olusturur_Token_Yukleyen()
    {
        var (db, tenantId, branchId, staffId) = await SetupAsync();
        var taskId = await AddTaskAsync(db, tenantId, branchId);
        var up = await UploadHandler(db).Handle(
            new CreateUploadUrlCommand(AttachmentOwnerType.Task, taskId, "image/jpeg", "k.jpg"),
            CancellationToken.None);

        var result = await ConfirmHandler(db, staffId).Handle(
            new ConfirmAttachmentCommand(AttachmentOwnerType.Task, taskId, up.Key, "image/jpeg", "k.jpg"),
            CancellationToken.None);

        var saved = await db.Attachments.FirstAsync(a => a.Id == result.AttachmentId);
        Assert.Equal(taskId, saved.OwnerId);
        Assert.Equal(AttachmentOwnerType.Task, saved.OwnerType);
        Assert.Equal(up.Key, saved.StorageKey);
        Assert.Equal(staffId, saved.UploadedByUserId);
    }

    // ── 4) Confirm: key BAŞKA sahibe ait prefiks taşıyorsa reddedilir ──
    [Fact]
    public async Task Confirm_Yanlis_Owner_Key_Reddedilir()
    {
        var (db, tenantId, branchId, staffId) = await SetupAsync();
        var taskId = await AddTaskAsync(db, tenantId, branchId);
        // Başka bir sahip Id'siyle üretilmiş gibi bir key.
        var foreignKey = $"task/{Guid.NewGuid():N}/abc.jpg";

        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            ConfirmHandler(db, staffId).Handle(
                new ConfirmAttachmentCommand(AttachmentOwnerType.Task, taskId, foreignKey, "image/jpeg", "k.jpg"),
                CancellationToken.None));
    }

    // Kendi prefiksiyle başlayıp ".." ile başka kaydın (başka işletmenin) dosyasına çıkan key geçmez.
    [Theory]
    [InlineData("../{0}/{1}.jpg")]
    [InlineData("../../trainingcard/{0}/{1}.jpg")]
    [InlineData("{1}.jpg/../../{0}/{1}.jpg")]
    [InlineData("..\\{0}\\{1}.jpg")]
    [InlineData("{1}.html")]
    [InlineData("{1}")]
    [InlineData("foto.jpg")]
    [InlineData("")]
    public async Task Confirm_Disari_Cikan_Ya_Da_Uydurma_Key_Reddedilir(string rest)
    {
        var (db, tenantId, branchId, staffId) = await SetupAsync();
        var taskId = await AddTaskAsync(db, tenantId, branchId);
        var key = $"task/{taskId:N}/" + string.Format(rest, Guid.NewGuid().ToString("N"), Guid.NewGuid().ToString("N"));

        await Assert.ThrowsAsync<InvalidOperationException>(() => ConfirmHandler(db, staffId).Handle(
            new ConfirmAttachmentCommand(AttachmentOwnerType.Task, taskId, key, "image/jpeg", "k.jpg"), default));
        Assert.False(await db.Attachments.AnyAsync());
    }

    // Eski ya da elle yazılmış bir kayıt böyle bir key taşısa bile depo dosyayı açmaz ve silmez.
    [Fact]
    public async Task Depo_Ust_Klasore_Cikan_Keyi_Acmaz_Silmez()
    {
        var dir = Path.Combine(Path.GetTempPath(), $"shift-test-{Guid.NewGuid():N}");
        try
        {
            var storage = new LocalFileStorage(Options.Create(new FileStorageOptions { LocalBasePath = dir }));
            Assert.True(await storage.SaveAsync("task/b/foto.jpg", Jpeg(1), default));
            Assert.Throws<InvalidOperationException>(() => storage.TryOpenRead("task/a/../b/foto.jpg", out _, out _));
            await Assert.ThrowsAsync<InvalidOperationException>(() => storage.DeleteAsync("task/a/../b/foto.jpg", default));
            Assert.True(File.Exists(Path.Combine(dir, "task/b/foto.jpg")));
        }
        finally { if (Directory.Exists(dir)) Directory.Delete(dir, true); }
    }

    // ── 5) List: iliştirmeler indirme URL'leriyle gelir ──
    [Fact]
    public async Task List_Indirme_Urlleriyle_Gelir()
    {
        var (db, tenantId, branchId, staffId) = await SetupAsync();
        var taskId = await AddTaskAsync(db, tenantId, branchId);
        var up = await UploadHandler(db).Handle(
            new CreateUploadUrlCommand(AttachmentOwnerType.Task, taskId, "image/jpeg", "k.jpg"),
            CancellationToken.None);
        await ConfirmHandler(db, staffId).Handle(
            new ConfirmAttachmentCommand(AttachmentOwnerType.Task, taskId, up.Key, "image/jpeg", "k.jpg"),
            CancellationToken.None);

        var list = await new ListAttachmentsHandler(db, new FakeFileStorage()).Handle(
            new ListAttachmentsQuery(AttachmentOwnerType.Task, taskId), CancellationToken.None);

        Assert.Single(list);
        Assert.Equal($"https://fake/download/{up.Key}", list[0].DownloadUrl);
        Assert.Equal("Personel", list[0].UploadedByUserName);
    }

    // ── 6) ChecklistRunItem sahibi: run maddesi üzerinden doğrulanır ──
    [Fact]
    public async Task UploadUrl_ChecklistRunItem_Owner_Calisir()
    {
        var (db, tenantId, branchId, _) = await SetupAsync();
        var run = new ChecklistRun
        {
            TenantId = tenantId,
            BranchId = branchId,
            ChecklistId = Guid.NewGuid(),
            ChecklistName = "Acilis",
            RunDate = new DateOnly(2026, 6, 25),
            Items = { new ChecklistRunItem { TenantId = tenantId, Text = "Madde", SortOrder = 0 } }
        };
        db.ChecklistRuns.Add(run);
        await db.SaveChangesAsync();
        var itemId = run.Items.First().Id;

        var result = await UploadHandler(db).Handle(
            new CreateUploadUrlCommand(AttachmentOwnerType.ChecklistRunItem, itemId, "image/png", "p.png"),
            CancellationToken.None);

        Assert.StartsWith($"checklistrunitem/{itemId:N}/", result.Key);
    }
}
