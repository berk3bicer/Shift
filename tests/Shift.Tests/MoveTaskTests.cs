using Microsoft.EntityFrameworkCore;
using Shift.Application.Features.Tasks.Move;
using Shift.Domain.Entities;
using Shift.Infrastructure.Persistence;

namespace Shift.Tests;

// Kanban state machine (MoveTaskHandler): serbest hareket politikası + Done yan
// etkileri (tamamlanma damgası + bildirim) + reopen temizliği + aynı-duruma guard.
public class MoveTaskTests
{
    // Ortak kurulum: tenant + şube + iki kullanıcı (oluşturan yönetici + atanan personel).
    private static async Task<(ShiftDbContext db, Guid branchId, Guid creatorId, Guid staffId)>
        SetupAsync()
    {
        var tenantId = Guid.NewGuid();
        var tenantProvider = new FakeTenantProvider { CurrentTenantId = tenantId };
        var options = new DbContextOptionsBuilder<ShiftDbContext>()
            .UseInMemoryDatabase(databaseName: Guid.NewGuid().ToString())
            .Options;
        var db = new ShiftDbContext(options, tenantProvider);

        var branch = new Branch { TenantId = tenantId, Name = "Test Sube" };
        var creator = new User { TenantId = tenantId, FullName = "Yonetici", Email = "y@x.com", PasswordHash = "x" };
        var staff = new User { TenantId = tenantId, FullName = "Personel", Email = "p@x.com", PasswordHash = "x" };
        db.Branches.Add(branch);
        db.Users.AddRange(creator, staff);
        await db.SaveChangesAsync();
        return (db, branch.Id, creator.Id, staff.Id);
    }

    // Yardımcı: belirli durumda bir görev ekler. creatorId = oluşturan (bildirim hedefi).
    private static async Task<Guid> AddTaskAsync(
        ShiftDbContext db, Guid branchId, Guid creatorId, TaskItemStatus status)
    {
        var task = new TaskItem
        {
            BranchId = branchId,
            Title = "Masalari sil",
            Category = TaskCategory.Cleaning,
            Priority = TaskPriority.Medium,
            Status = status,
            CreatedByUserId = creatorId
        };
        db.Tasks.Add(task);
        await db.SaveChangesAsync();
        return task.Id;
    }

    // Yardımcı: hareketi yapan kullanıcıyı (token) belirleyerek handler kur.
    private static MoveTaskHandler HandlerAs(ShiftDbContext db, Guid actorId)
        => new(db, new FakeCurrentUserProvider { CurrentUserId = actorId });

    // ── 1) ToDo → InProgress: StartedAt damgalanır, Done yan etkisi yok ──
    [Fact]
    public async Task ToDo_InProgress_StartedAt_Damgalanir()
    {
        var (db, branchId, creatorId, staffId) = await SetupAsync();
        var taskId = await AddTaskAsync(db, branchId, creatorId, TaskItemStatus.ToDo);

        var result = await HandlerAs(db, staffId).Handle(
            new MoveTaskCommand(taskId, TaskItemStatus.InProgress), CancellationToken.None);

        var saved = await db.Tasks.FirstAsync(t => t.Id == taskId);
        Assert.Equal("InProgress", result.Status);
        Assert.Equal(TaskItemStatus.InProgress, saved.Status);
        Assert.NotNull(saved.StartedAt);
        Assert.Null(saved.CompletedAt);
        Assert.Equal(0, await db.Notifications.CountAsync());
    }

    // ── 2) InProgress → Done: CompletedAt + CompletedBy + oluşturana bildirim ──
    [Fact]
    public async Task InProgress_Done_Tamamlanma_Damgasi_Ve_Bildirim()
    {
        var (db, branchId, creatorId, staffId) = await SetupAsync();
        var taskId = await AddTaskAsync(db, branchId, creatorId, TaskItemStatus.InProgress);

        await HandlerAs(db, staffId).Handle(
            new MoveTaskCommand(taskId, TaskItemStatus.Done), CancellationToken.None);

        var saved = await db.Tasks.FirstAsync(t => t.Id == taskId);
        Assert.Equal(TaskItemStatus.Done, saved.Status);
        Assert.NotNull(saved.CompletedAt);
        Assert.Equal(staffId, saved.CompletedByUserId);          // tamamlayan = hareketi yapan
        // Oluşturana (yönetici) "tamamlandı" bildirimi: kim, hangi görevi.
        var note = await db.Notifications.SingleAsync(n => n.UserId == creatorId && n.Type == NotificationType.TaskCompleted);
        Assert.Equal("Personel \"Masalari sil\" görevini tamamladı.", note.Message);
    }

    [Fact]
    public async Task Kendi_Gorevini_Bitirene_Bildirim_Gitmez()
    {
        var (db, branchId, creatorId, _) = await SetupAsync();
        var taskId = await AddTaskAsync(db, branchId, creatorId, TaskItemStatus.InProgress);

        await HandlerAs(db, creatorId).Handle(new MoveTaskCommand(taskId, TaskItemStatus.Done), CancellationToken.None);

        Assert.Empty(await db.Notifications.ToListAsync());
    }

    // ── 3) ToDo → Done (atlama serbest): hızlı bitir, yine tamamlanma + bildirim ──
    [Fact]
    public async Task ToDo_Done_Atlama_Serbest_Tamamlanir()
    {
        var (db, branchId, creatorId, staffId) = await SetupAsync();
        var taskId = await AddTaskAsync(db, branchId, creatorId, TaskItemStatus.ToDo);

        await HandlerAs(db, staffId).Handle(
            new MoveTaskCommand(taskId, TaskItemStatus.Done), CancellationToken.None);

        var saved = await db.Tasks.FirstAsync(t => t.Id == taskId);
        Assert.Equal(TaskItemStatus.Done, saved.Status);
        Assert.NotNull(saved.CompletedAt);
        Assert.Equal(1, await db.Notifications.CountAsync(n => n.Type == NotificationType.TaskCompleted));
    }

    // ── 4) Done → InProgress (reopen): tamamlanma izi TEMİZLENİR ──
    [Fact]
    public async Task Done_InProgress_Reopen_Tamamlanma_Temizlenir()
    {
        var (db, branchId, creatorId, staffId) = await SetupAsync();
        var taskId = await AddTaskAsync(db, branchId, creatorId, TaskItemStatus.ToDo);

        // ToDo → Done (tamamla) → InProgress (geri aç)
        await HandlerAs(db, staffId).Handle(
            new MoveTaskCommand(taskId, TaskItemStatus.Done), CancellationToken.None);
        await HandlerAs(db, staffId).Handle(
            new MoveTaskCommand(taskId, TaskItemStatus.InProgress), CancellationToken.None);

        var saved = await db.Tasks.FirstAsync(t => t.Id == taskId);
        Assert.Equal(TaskItemStatus.InProgress, saved.Status);
        Assert.Null(saved.CompletedAt);                          // reopen temizledi
        Assert.Null(saved.CompletedByUserId);
    }

    // ── 5) GUARD: aynı duruma taşıma reddedilir ──
    [Fact]
    public async Task Ayni_Duruma_Tasima_Reddedilir()
    {
        var (db, branchId, creatorId, staffId) = await SetupAsync();
        var taskId = await AddTaskAsync(db, branchId, creatorId, TaskItemStatus.ToDo);

        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            HandlerAs(db, staffId).Handle(
                new MoveTaskCommand(taskId, TaskItemStatus.ToDo), CancellationToken.None));
    }

    // ── 6) StartedAt İLK girişte sabitlenir, sonraki InProgress dönüşünde EZİLMEZ ──
    [Fact]
    public async Task StartedAt_Ilk_Giriste_Sabitlenir_Ezilmez()
    {
        var (db, branchId, creatorId, staffId) = await SetupAsync();
        var taskId = await AddTaskAsync(db, branchId, creatorId, TaskItemStatus.ToDo);
        var handler = HandlerAs(db, staffId);

        // ToDo → InProgress (ilk başlangıç damgası)
        await handler.Handle(new MoveTaskCommand(taskId, TaskItemStatus.InProgress), CancellationToken.None);
        var firstStarted = (await db.Tasks.FirstAsync(t => t.Id == taskId)).StartedAt;

        // InProgress → Done → InProgress (ikinci kez InProgress)
        await handler.Handle(new MoveTaskCommand(taskId, TaskItemStatus.Done), CancellationToken.None);
        await handler.Handle(new MoveTaskCommand(taskId, TaskItemStatus.InProgress), CancellationToken.None);
        var secondStarted = (await db.Tasks.FirstAsync(t => t.Id == taskId)).StartedAt;

        Assert.Equal(firstStarted, secondStarted);               // ilk damga korundu
    }

    // ── 7) Oluşturanı bilinmeyen görev Done olunca bildirim ATILMAZ (null guard) ──
    [Fact]
    public async Task Olusturani_Null_Gorev_Done_Bildirim_Atmaz()
    {
        var (db, branchId, _, staffId) = await SetupAsync();
        // CreatedByUserId null bir görev (ör. sistem/seed kaynaklı).
        var task = new TaskItem
        {
            BranchId = branchId,
            Title = "Sahipsiz gorev",
            Category = TaskCategory.Service,
            Status = TaskItemStatus.InProgress,
            CreatedByUserId = null
        };
        db.Tasks.Add(task);
        await db.SaveChangesAsync();

        await HandlerAs(db, staffId).Handle(
            new MoveTaskCommand(task.Id, TaskItemStatus.Done), CancellationToken.None);

        var saved = await db.Tasks.FirstAsync(t => t.Id == task.Id);
        Assert.NotNull(saved.CompletedAt);                       // tamamlanma yine damgalanır
        Assert.Equal(0, await db.Notifications.CountAsync());    // ama bildirim yok
    }

    [Fact]
    public async Task Fotograf_Isteyen_Gorev_Fotografsiz_Tamamlanamaz_Istemeyen_Tamamlanir()
    {
        var (db, branchId, creatorId, staffId) = await SetupAsync();
        var free = await AddTaskAsync(db, branchId, creatorId, TaskItemStatus.InProgress);
        await HandlerAs(db, staffId).Handle(new MoveTaskCommand(free, TaskItemStatus.Done), CancellationToken.None);

        var strict = await AddTaskAsync(db, branchId, creatorId, TaskItemStatus.InProgress);
        var task = await db.Tasks.FirstAsync(t => t.Id == strict);
        task.RequiresPhoto = true;
        task.AssignedUserId = staffId;
        await db.SaveChangesAsync();
        var move = new MoveTaskCommand(strict, TaskItemStatus.Done);
        var e = await Assert.ThrowsAsync<InvalidOperationException>(() => HandlerAs(db, staffId).Handle(move, CancellationToken.None));
        Assert.Contains("fotoğraf ekle", e.Message);

        db.Attachments.Add(new Attachment { OwnerType = AttachmentOwnerType.Task, OwnerId = strict, StorageKey = "task/x.jpg", UploadedByUserId = staffId });
        await db.SaveChangesAsync();
        await HandlerAs(db, staffId).Handle(move, CancellationToken.None);

        // Personel eklediği fotoğrafı kendi listesinde görür.
        var mine = Assert.Single(await new Shift.Application.Features.Tasks.Mine.MyTasksHandler(
                db, new FakeCurrentUserProvider { CurrentUserId = staffId }, new FakeFileStorage())
            .Handle(new Shift.Application.Features.Tasks.Mine.MyTasksQuery(null), CancellationToken.None));
        Assert.True(mine.RequiresPhoto);
        Assert.NotNull(mine.PhotoUrl);
    }

    [Fact]
    public async Task Tumunu_Okundu_Yap_Yalniz_Kendininkini_Ve_Gorulenleri_Isaretler()
    {
        var (db, _, me, other) = await SetupAsync();
        var seen = new DateTime(2026, 12, 24, 10, 0, 0, DateTimeKind.Utc);
        Notification N(Guid user, DateTime at) => new() { UserId = user, Type = NotificationType.TaskAssigned, Message = "x", CreatedAt = at };
        var (old, last, late, theirs) = (N(me, seen.AddHours(-1)), N(me, seen), N(me, seen.AddSeconds(1)), N(other, seen));
        db.Notifications.AddRange(old, last, late, theirs);
        await db.SaveChangesAsync();
        // Ekleme anı kayıtta damgalanıyorsa istenen anlara geri al.
        (old.CreatedAt, last.CreatedAt, late.CreatedAt, theirs.CreatedAt) = (seen.AddHours(-1), seen, seen.AddSeconds(1), seen);
        await db.SaveChangesAsync();

        await new Shift.Application.Features.Notifications.MarkAllRead.MarkAllNotificationsReadHandler(
                db, new FakeCurrentUserProvider { CurrentUserId = me })
            .Handle(new(seen), CancellationToken.None);

        Assert.True(old.IsRead && last.IsRead);
        Assert.False(late.IsRead);   // liste açıkken düştü, henüz görülmedi
        Assert.False(theirs.IsRead);
    }

    [Fact]
    public async Task Cevap_Tamamlanma_Bildirimine_Eklenir_Sonradan_Yazilan_Ayrica_Bildirilir()
    {
        var (db, branchId, creatorId, staffId) = await SetupAsync();
        var id = await AddTaskAsync(db, branchId, creatorId, TaskItemStatus.InProgress);
        var reply = new Shift.Application.Features.Tasks.Reply.ReplyTaskHandler(db, new FakeCurrentUserProvider { CurrentUserId = staffId });

        await reply.Handle(new(id, "  Süt az geldi,\n iki kasa eksik.  "), CancellationToken.None);
        Assert.Empty(await db.Notifications.ToListAsync()); // bitmeden yazılan, tamamlanınca gider
        await HandlerAs(db, staffId).Handle(new MoveTaskCommand(id, TaskItemStatus.Done), CancellationToken.None);
        var first = Assert.Single(await db.Notifications.ToListAsync());
        Assert.EndsWith("görevini tamamladı. Cevabı: Süt az geldi, iki kasa eksik.", first.Message);
        Assert.Equal(creatorId, first.UserId);

        await reply.Handle(new(id, "Süt az geldi,\n iki kasa eksik."), CancellationToken.None); // aynı metin: yeni bildirim yok
        Assert.Single(await db.Notifications.ToListAsync());
        await reply.Handle(new(id, new string('a', 300)), CancellationToken.None);
        var late = Assert.Single(await db.Notifications.Where(n => n.Id != first.Id).ToListAsync());
        Assert.Contains("görevine cevap yazdı: ", late.Message);
        Assert.EndsWith("…", late.Message);

        await reply.Handle(new(id, " "), CancellationToken.None); // boş metin siler, bildirim gitmez
        var task = await db.Tasks.FirstAsync(t => t.Id == id);
        Assert.Null(task.Reply);
        Assert.Null(task.ReplyByUserId);
        Assert.Equal(2, await db.Notifications.CountAsync());
    }

    [Fact]
    public async Task Toplu_Silme_Yalniz_Secilen_Tamamlanmislari_Ve_Fotograflarini_Siler()
    {
        var (db, branchId, creatorId, staffId) = await SetupAsync();
        var gone = await AddTaskAsync(db, branchId, creatorId, TaskItemStatus.Done);
        var kept = await AddTaskAsync(db, branchId, creatorId, TaskItemStatus.Done);      // seçimden çıkarıldı
        var reopened = await AddTaskAsync(db, branchId, creatorId, TaskItemStatus.InProgress); // bu arada geri açıldı
        foreach (var (id, key) in new[] { (gone, "a.jpg"), (gone, "b.jpg"), (kept, "c.jpg") })
            db.Attachments.Add(new Attachment { OwnerType = AttachmentOwnerType.Task, OwnerId = id, StorageKey = key, UploadedByUserId = staffId });
        await db.SaveChangesAsync();
        var storage = new FakeFileStorage();
        var handler = new Shift.Application.Features.Tasks.Delete.DeleteTaskHandler(db, storage);

        Assert.Equal(0, await handler.Handle(new Shift.Application.Features.Tasks.Delete.DeleteDoneTasksCommand(Guid.NewGuid(), [gone]), CancellationToken.None)); // başka şube
        Assert.Equal(1, await handler.Handle(new Shift.Application.Features.Tasks.Delete.DeleteDoneTasksCommand(branchId, [gone, reopened, Guid.NewGuid()]), CancellationToken.None));

        Assert.Equal(new[] { kept, reopened }.Order(), (await db.Tasks.Select(t => t.Id).ToListAsync()).Order());
        Assert.Equal(["a.jpg", "b.jpg"], storage.Deleted.Order());
        Assert.Equal("c.jpg", Assert.Single(await db.Attachments.ToListAsync()).StorageKey);
    }
}
