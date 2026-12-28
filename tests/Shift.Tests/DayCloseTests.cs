using MediatR;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Shift.Application.Common.Exceptions;
using Shift.Application.Common.Services;
using Shift.Application.Features.Announcements.Create;
using Shift.Application.Features.Announcements.List;
using Shift.Application.Features.Announcements.Manage;
using Shift.Application.Features.Announcements.Mine;
using Shift.Application.Features.Branches.Delete;
using Shift.Application.Features.ChecklistRuns.Delete;
using Shift.Application.Features.DayClosing;
using Shift.Application.Features.Notifications.Dismiss;
using Shift.Application.Features.Notifications.List;
using Shift.Application.Features.Positions.Create;
using Shift.Application.Features.Positions.Delete;
using Shift.Application.Features.Staff.Erase;
using Shift.Application.Features.Tasks.Favorites;
using Shift.Domain.Entities;
using Shift.Infrastructure.Background;
using Shift.Infrastructure.MultiTenancy;
using Shift.Infrastructure.Persistence;
using ShiftEntity = Shift.Domain.Entities.Shift;

namespace Shift.Tests;

// Silme düğmeleri, favori görevler ve günü kapat. Gerçek veritabanında, bütün boru hattından (yetki, doğrulama, kilit).
public class DayCloseTests : IClassFixture<PostgresFixture>
{
    private readonly PostgresFixture _pg;
    public DayCloseTests(PostgresFixture pg) => _pg = pg;

    private static readonly DateOnly Today = BusinessTime.DayOf(BusinessTime.Now());
    private static DateTime At(DateOnly day, int hour, int minute = 0) => day.ToDateTime(new TimeOnly(hour, minute), DateTimeKind.Utc);

    private sealed class World
    {
        public Guid Tenant, A, B, Barista, Kasa;
        public readonly Dictionary<string, Guid> Id = new();
    }

    private async Task<T> Scope<T>(Guid? tenant, Guid? user, Func<IServiceProvider, Task<T>> work)
    {
        await using var scope = _pg.Services.CreateAsyncScope();
        if (tenant is { } t) scope.ServiceProvider.GetRequiredService<TenantProvider>().SetTenantId(t);
        if (user is { } u) scope.ServiceProvider.GetRequiredService<CurrentUserProvider>().SetUserId(u);
        return await work(scope.ServiceProvider);
    }

    private Task<T> Db<T>(World w, Func<ShiftDbContext, Task<T>> work)
        => Scope(w.Tenant, null, sp => work(sp.GetRequiredService<ShiftDbContext>()));

    private Task Save(World w, params object[] rows) => Db(w, async db => { db.AddRange(rows); return await db.SaveChangesAsync(); });

    private Task<T> Send<T>(World w, string who, IRequest<T> request)
        => Scope(w.Tenant, w.Id[who], sp => sp.GetRequiredService<IMediator>().Send(request));

    private Task Send(World w, string who, IRequest request)
        => Scope(w.Tenant, w.Id[who], async sp => { await sp.GetRequiredService<IMediator>().Send(request); return 0; });

    private Task<List<Notification>> Sent(World w, NotificationType type)
        => Db(w, db => db.Notifications.Where(n => n.Type == type).ToListAsync());

    private async Task<World> SetupAsync()
    {
        var tenant = new Tenant { Name = "İşletme" };
        var w = new World { Tenant = tenant.Id };
        await Scope(null, null, async sp =>
        {
            var db = sp.GetRequiredService<ShiftDbContext>();
            var roles = await db.Roles.ToDictionaryAsync(r => r.Type, r => r.Id);
            var a = new Branch { TenantId = tenant.Id, Name = "A" };
            var b = new Branch { TenantId = tenant.Id, Name = "B" };
            var barista = new Position { TenantId = tenant.Id, Name = "Barista" };
            var kasa = new Position { TenantId = tenant.Id, Name = "Kasa" };
            db.AddRange(tenant, a, b, barista, kasa);
            (w.A, w.B, w.Barista, w.Kasa) = (a.Id, b.Id, barista.Id, kasa.Id);
            var closerRole = new CustomRole { TenantId = tenant.Id, Name = "Kapanışçı", Permissions = Permission.DayClose };
            db.Add(closerRole);
            foreach (var (name, role, branch, position) in new (string, RoleType, Guid?, Guid?)[]
            {
                ("sahip", RoleType.Owner, null, null), ("mudur", RoleType.Manager, a.Id, null), ("kidemli", RoleType.AssistantManager, a.Id, null),
                ("egitmen", RoleType.Trainer, a.Id, null), ("kapanisci", RoleType.Custom, a.Id, null), ("elif", RoleType.Staff, a.Id, barista.Id),
                ("can", RoleType.Staff, a.Id, barista.Id), ("mudurB", RoleType.Manager, b.Id, null)
            })
            {
                var user = new User
                {
                    TenantId = tenant.Id, FullName = name, Email = $"{Guid.NewGuid():N}@x.com", PasswordHash = "x", IsActive = true,
                    EmailVerifiedAt = DateTime.UtcNow, PositionId = position, CustomRoleId = role == RoleType.Custom ? closerRole.Id : null
                };
                db.AddRange(user, new UserRole { TenantId = tenant.Id, UserId = user.Id, RoleId = roles[role] });
                if (branch is { } id) db.Add(new UserBranch { TenantId = tenant.Id, UserId = user.Id, BranchId = id });
                w.Id[name] = user.Id;
            }
            return await db.SaveChangesAsync();
        });
        return w;
    }

    // ── Duyuru ──

    [PostgresFact]
    public async Task Duyuru_Duzenlenir_Ve_Bildirimleriyle_Silinir()
    {
        var w = await SetupAsync();
        var made = await Send(w, "mudur", new CreateAnnouncementCommand("Eski", "Metin", w.A, null));
        var count = (await Sent(w, NotificationType.AnnouncementPosted)).Count;

        await Assert.ThrowsAsync<ForbiddenAccessException>(() => Send(w, "kidemli", new DeleteAnnouncementCommand(made.AnnouncementId)));
        await Assert.ThrowsAsync<ForbiddenAccessException>(() => Send(w, "mudurB", new UpdateAnnouncementCommand(made.AnnouncementId, "x", "y")));
        var other = await SetupAsync();
        await Assert.ThrowsAsync<KeyNotFoundException>(() => Send(other, "sahip", new DeleteAnnouncementCommand(made.AnnouncementId)));
        Assert.False((await Send(w, "elif", new MyAnnouncementsQuery())).Single().CanEdit);
        Assert.Null((await Send(w, "mudur", new ListAnnouncementsQuery(w.A, null))).Single().UpdatedAt);

        await Send(w, "mudur", new UpdateAnnouncementCommand(made.AnnouncementId, "Yeni", "Yeni metin"));
        var row = (await Send(w, "mudur", new ListAnnouncementsQuery(w.A, null))).Single();
        Assert.Equal(("Yeni", "Yeni metin", true, true), (row.Title, row.Body, row.CanEdit, row.UpdatedAt != null));
        var notices = await Sent(w, NotificationType.AnnouncementPosted);
        Assert.Equal(count, notices.Count);
        Assert.All(notices, n => Assert.Equal("Yeni", n.Message));

        await Send(w, "sahip", new DeleteAnnouncementCommand(made.AnnouncementId));
        Assert.Empty(await Sent(w, NotificationType.AnnouncementPosted));
        Assert.Empty(await Send(w, "elif", new MyAnnouncementsQuery()));

        // Bütün şubelere açık duyuruya yalnız sahip dokunur.
        var all = await Send(w, "sahip", new CreateAnnouncementCommand("Genel", "Metin", null, null));
        await Assert.ThrowsAsync<ForbiddenAccessException>(() => Send(w, "mudur", new DeleteAnnouncementCommand(all.AnnouncementId)));
    }

    // ── Bildirim ──

    [PostgresFact]
    public async Task Silinen_Hatirlatma_Yeniden_Gitmez_Baskasininki_Silinemez()
    {
        var w = await SetupAsync();
        var now = BusinessTime.Now();
        await Save(w, new ShiftEntity { TenantId = w.Tenant, BranchId = w.A, PositionId = w.Barista, UserId = w.Id["elif"],
            StartTime = now.AddMinutes(30), EndTime = now.AddHours(4), Status = ShiftStatus.Published });
        Task Sweep() => Scope(null, null, async sp => await ReminderSweep.RunAsync(sp.GetRequiredService<ShiftDbContext>(), now, default));
        await Sweep();
        var reminder = Assert.Single(await Sent(w, NotificationType.ShiftReminder));

        await Assert.ThrowsAsync<ForbiddenAccessException>(() => Send(w, "can", new DismissNotificationCommand(reminder.Id)));
        var other = await SetupAsync();
        await Assert.ThrowsAsync<KeyNotFoundException>(() => Send(other, "sahip", new DismissNotificationCommand(reminder.Id)));

        await Send(w, "elif", new DismissNotificationCommand(reminder.Id));
        Assert.Empty(await Send(w, "elif", new ListNotificationsQuery()));
        Assert.Equal(0, await Db(w, db => db.Notifications.CountAsync(n => n.UserId == w.Id["elif"] && !n.IsRead)));
        await Sweep();
        Assert.Single(await Sent(w, NotificationType.ShiftReminder));

        // Okunanları temizle: okunmamış durur.
        await Save(w, new Notification { TenantId = w.Tenant, UserId = w.Id["elif"], Message = "okundu", IsRead = true },
            new Notification { TenantId = w.Tenant, UserId = w.Id["elif"], Message = "yeni" },
            new Notification { TenantId = w.Tenant, UserId = w.Id["can"], Message = "onun", IsRead = true });
        await Send(w, "elif", new DismissReadNotificationsCommand());
        Assert.Equal("yeni", Assert.Single(await Send(w, "elif", new ListNotificationsQuery())).Message);
        Assert.Single(await Send(w, "can", new ListNotificationsQuery()));
    }

    // ── Pozisyon ve şube ──

    [PostgresFact]
    public async Task Pozisyon_Silinir_Kaldirilir_Ya_Da_Engellenir()
    {
        var w = await SetupAsync();
        var blocked = await Assert.ThrowsAsync<InvalidOperationException>(() => Send(w, "sahip", new DeletePositionCommand(w.Barista)));
        Assert.Equal("Bu pozisyonda 2 kişi var. Önce onların pozisyonunu değiştir.", blocked.Message);
        // Tek şubenin yöneticisi ortak pozisyonu silemez.
        await Assert.ThrowsAsync<ForbiddenAccessException>(() => Send(w, "mudur", new DeletePositionCommand(w.Kasa)));

        var future = new ShiftEntity { TenantId = w.Tenant, BranchId = w.A, PositionId = w.Kasa,
            StartTime = At(Today.AddDays(3), 9), EndTime = At(Today.AddDays(3), 17), Status = ShiftStatus.Published };
        await Save(w, future);
        await Assert.ThrowsAsync<InvalidOperationException>(() => Send(w, "sahip", new DeletePositionCommand(w.Kasa)));

        await Db(w, db => db.Shifts.Where(s => s.Id == future.Id)
            .ExecuteUpdateAsync(s => s.SetProperty(x => x.StartTime, At(Today.AddDays(-9), 9)).SetProperty(x => x.EndTime, At(Today.AddDays(-9), 17))));
        Assert.False((await Send(w, "sahip", new DeletePositionCommand(w.Kasa))).Deleted);
        Assert.False(await Db(w, db => db.Positions.Where(p => p.Id == w.Kasa).Select(p => p.IsActive).SingleAsync()));

        // Aynı adla yeniden eklemek kaldırılanı geri açar.
        Assert.Equal(w.Kasa, (await Send(w, "sahip", new CreatePositionCommand("Kasa", null, null))).PositionId);

        var unused = (await Send(w, "sahip", new CreatePositionCommand("Kurye", null, null))).PositionId;
        var other = await SetupAsync();
        await Assert.ThrowsAsync<KeyNotFoundException>(() => Send(other, "sahip", new DeletePositionCommand(unused)));
        Assert.True((await Send(w, "sahip", new DeletePositionCommand(unused))).Deleted);
        Assert.False(await Db(w, db => db.Positions.AnyAsync(p => p.Id == unused)));
    }

    [PostgresFact]
    public async Task Yalniz_Bos_Sube_Silinir()
    {
        var w = await SetupAsync();
        await Assert.ThrowsAsync<ForbiddenAccessException>(() => Send(w, "mudurB", new DeleteBranchCommand(w.B)));
        var staffed = await Assert.ThrowsAsync<InvalidOperationException>(() => Send(w, "sahip", new DeleteBranchCommand(w.B)));
        Assert.Contains("kişiler", staffed.Message);
        await Save(w, new UserBranch { TenantId = w.Tenant, UserId = w.Id["mudurB"], BranchId = w.A });

        var note = new ShiftNote { TenantId = w.Tenant, BranchId = w.B, NoteDate = Today, Content = "x" };
        await Save(w, note);
        var full = await Assert.ThrowsAsync<InvalidOperationException>(() => Send(w, "sahip", new DeleteBranchCommand(w.B)));
        Assert.Equal("Bu şubede kayıt var, silinemez.", full.Message);
        await Db(w, db => db.ShiftNotes.Where(n => n.Id == note.Id).ExecuteDeleteAsync());

        var other = await SetupAsync();
        await Assert.ThrowsAsync<KeyNotFoundException>(() => Send(other, "sahip", new DeleteBranchCommand(w.B)));
        await Send(w, "sahip", new DeleteBranchCommand(w.B));
        Assert.Equal([w.A], await Db(w, db => db.Branches.Select(b => b.Id).ToListAsync()));
        var last = await Assert.ThrowsAsync<InvalidOperationException>(() => Send(w, "sahip", new DeleteBranchCommand(w.A)));
        Assert.Equal("Tek şube silinemez.", last.Message);
    }

    // ── Kontrol listesi turu ──

    [PostgresFact]
    public async Task Yalniz_Dokunulmamis_Bugunku_Tur_Silinir_Gunluk_Liste_Silinemez()
    {
        var w = await SetupAsync();
        var today = DateOnly.FromDateTime(BusinessTime.Now());
        async Task<ChecklistRun> Run(int days, DateOnly date, Action<ChecklistRunItem>? touch = null)
        {
            var list = new Checklist { TenantId = w.Tenant, BranchId = w.A, Name = "Liste", Days = days };
            var item = new ChecklistRunItem { TenantId = w.Tenant, Text = "madde" };
            touch?.Invoke(item);
            var run = new ChecklistRun { TenantId = w.Tenant, BranchId = w.A, Checklist = list, RunDate = date, ChecklistName = "Liste", Items = [item] };
            await Save(w, list, run);
            return run;
        }

        var clean = await Run(0, today);
        await Assert.ThrowsAsync<ForbiddenAccessException>(() => Send(w, "kidemli", new DeleteChecklistRunCommand(clean.Id)));
        await Assert.ThrowsAsync<ForbiddenAccessException>(() => Send(w, "mudurB", new DeleteChecklistRunCommand(clean.Id)));
        foreach (var bad in new[]
        {
            await Run(0, today, i => i.IsChecked = true), await Run(0, today, i => i.Comment = "not"), await Run(0, today.AddDays(-1)),
            await Run(127, today)
        })
            await Assert.ThrowsAsync<InvalidOperationException>(() => Send(w, "mudur", new DeleteChecklistRunCommand(bad.Id)));

        await Send(w, "mudur", new DeleteChecklistRunCommand(clean.Id));
        await Scope(null, null, async sp => await ReminderSweep.RunAsync(sp.GetRequiredService<ShiftDbContext>(), BusinessTime.Now(), default));
        Assert.False(await Db(w, db => db.ChecklistRuns.AnyAsync(r => r.ChecklistId == clean.ChecklistId)));
    }

    // ── Favori görevler ──

    [PostgresFact]
    public async Task Favoriler_Ortak_Liste_Ayni_Baslik_Iki_Kez_Olmaz()
    {
        var w = await SetupAsync();
        SaveFavoriteTaskCommand New(string title, Guid? position = null, Guid? id = null)
            => new(id, title, null, TaskPriority.High, TaskCategory.Cleaning, true, position);

        var first = await Send(w, "kidemli", New(" Zemin İncele "));
        await Assert.ThrowsAsync<InvalidOperationException>(() => Send(w, "mudur", New("zemin incele")));
        await Assert.ThrowsAsync<ForbiddenAccessException>(() => Send(w, "elif", New("Başka")));
        await Assert.ThrowsAsync<ForbiddenAccessException>(() => Send(w, "elif", new ListFavoriteTasksQuery()));
        await Send(w, "mudur", New("Zemin incele", w.Barista, first)); // kendi başlığıyla güncellenebilir
        var row = (await Send(w, "egitmen", new ListFavoriteTasksQuery())).Single();
        Assert.Equal(("Zemin incele", "Barista", true), (row.Title, row.AssignedPositionName, row.RequiresPhoto));

        var other = await SetupAsync();
        Assert.Empty(await Send(other, "sahip", new ListFavoriteTasksQuery()));
        await Assert.ThrowsAsync<KeyNotFoundException>(() => Send(other, "sahip", new DeleteFavoriteTaskCommand(first)));

        for (var i = 1; i < FavoriteTaskHandlers.Max; i++) await Send(w, "sahip", New($"İş {i}"));
        await Assert.ThrowsAsync<InvalidOperationException>(() => Send(w, "sahip", New("Fazla")));
        await Send(w, "kidemli", new DeleteFavoriteTaskCommand(first));
        await Send(w, "sahip", New("Fazla"));
    }

    [PostgresFact]
    public async Task Favorilerden_Toplu_Gorev_Acilir_Ve_Haber_Gider()
    {
        var w = await SetupAsync();
        var a = await Send(w, "mudur", new SaveFavoriteTaskCommand(null, "Bir", "açıklama", TaskPriority.Low, TaskCategory.Service, true, w.Barista));
        var b = await Send(w, "mudur", new SaveFavoriteTaskCommand(null, "İki", null, TaskPriority.Low, TaskCategory.Service, false, null));
        var due = At(Today, 0);

        await Assert.ThrowsAsync<ForbiddenAccessException>(() => Send(w, "mudur", new CreateTasksFromFavoritesCommand(w.B, [a])));
        await Assert.ThrowsAsync<ForbiddenAccessException>(() => Send(w, "elif", new CreateTasksFromFavoritesCommand(w.A, [a])));
        await Assert.ThrowsAsync<ForbiddenAccessException>(() => Send(w, "mudur", new CreateTasksFromFavoritesCommand(w.A, [a], null, w.Id["mudurB"])));
        await Assert.ThrowsAsync<InvalidOperationException>(() => Send(w, "mudur", new CreateTasksFromFavoritesCommand(w.A, [a, Guid.NewGuid()])));
        Assert.Empty(await Db(w, db => db.Tasks.ToListAsync()));

        var made = await Send(w, "mudur", new CreateTasksFromFavoritesCommand(w.A, [b, a], due));
        Assert.Equal(2, made.TaskIds.Count);
        var tasks = await Db(w, db => db.Tasks.OrderBy(t => t.Title).ToListAsync());
        Assert.Equal(("Bir", w.Barista, due, "açıklama", true), (tasks[0].Title, tasks[0].AssignedPositionId!.Value, tasks[0].DueDate!.Value, tasks[0].Description, tasks[0].RequiresPhoto));
        Assert.Null(tasks[1].AssignedPositionId);
        Assert.Equal(new[] { w.Id["elif"], w.Id["can"] }.Order(), (await Sent(w, NotificationType.TaskAssigned)).Select(n => n.UserId).Order());

        // Kişi verilirse pozisyonun yerine geçer.
        var one = await Send(w, "mudur", new CreateTasksFromFavoritesCommand(w.A, [a], null, w.Id["can"]));
        var task = await Db(w, db => db.Tasks.SingleAsync(t => t.Id == one.TaskIds[0]));
        Assert.Equal((w.Id["can"], null), (task.AssignedUserId!.Value, task.AssignedPositionId));
        Assert.Single(await Sent(w, NotificationType.TaskAssigned), n => n.RelatedEntityId == task.Id);
    }

    // ── Günü kapat ──

    private async Task<DateOnly> FillDayAsync(World w)
    {
        var day = Today.AddDays(-2);
        var list = new Checklist { TenantId = w.Tenant, BranchId = w.A, Name = "Kapanış" };
        ShiftEntity Shift(string? who, DateOnly date, ShiftStatus status = ShiftStatus.Published) => new()
        {
            TenantId = w.Tenant, BranchId = w.A, PositionId = w.Barista, UserId = who is null ? null : w.Id[who],
            StartTime = At(date, 9), EndTime = At(date, 17), Status = status
        };
        await Save(w,
            Shift("elif", day), Shift("can", day), Shift("elif", day.AddDays(1)), Shift(null, day.AddDays(1)), Shift("can", day.AddDays(1), ShiftStatus.Draft),
            new TimeClock { TenantId = w.Tenant, UserId = w.Id["elif"], BranchId = w.A, CheckInTime = At(day, 8, 55), Method = ClockMethod.QR },
            // Gece 02:00 girişi önceki iş gününe, sabah 07:00 girişi kendi gününe yazılır.
            new TimeClock { TenantId = w.Tenant, UserId = w.Id["kidemli"], BranchId = w.A, CheckInTime = At(day.AddDays(1), 2), Method = ClockMethod.QR, CheckInPending = true },
            new TimeClock { TenantId = w.Tenant, UserId = w.Id["egitmen"], BranchId = w.A, CheckInTime = At(day.AddDays(1), 7), Method = ClockMethod.QR },
            list,
            new ChecklistRun { TenantId = w.Tenant, BranchId = w.A, Checklist = list, RunDate = day, ChecklistName = "Kapanış",
                Items = [new() { TenantId = w.Tenant, Text = "1", IsChecked = true }, new() { TenantId = w.Tenant, Text = "2" }] },
            new TaskItem { TenantId = w.Tenant, BranchId = w.A, Title = "Geciken", DueDate = At(day.AddDays(-1), 0), AssignedUserId = w.Id["can"] },
            new TaskItem { TenantId = w.Tenant, BranchId = w.A, Title = "O günün", DueDate = At(day, 0) },
            new TaskItem { TenantId = w.Tenant, BranchId = w.A, Title = "İleri", DueDate = At(day.AddDays(1), 0) },
            new TaskItem { TenantId = w.Tenant, BranchId = w.A, Title = "Biten", DueDate = At(day, 0), Status = TaskItemStatus.Done },
            new ShiftNote { TenantId = w.Tenant, BranchId = w.A, NoteDate = day, Content = "bozuk", Subject = "Kapı", Category = NoteCategory.Equipment },
            new ShiftNote { TenantId = w.Tenant, BranchId = w.A, NoteDate = day, Content = "gizli", Category = NoteCategory.Supply, ManagersOnly = true, CreatedByUserId = w.Id["mudur"] },
            new ShiftNote { TenantId = w.Tenant, BranchId = w.A, NoteDate = day, Content = "devir", Category = NoteCategory.Handover });
        return day;
    }

    private static DayItemDto Item(IReadOnlyList<DayItemDto> items, string key) => items.Single(i => i.Key == key);

    [Fact]
    public void Is_Gunu_Sabah_Altida_Doner()
    {
        var day = new DateOnly(2026, 3, 10);
        Assert.Equal(day.AddDays(-1), BusinessTime.DayOf(At(day, 2)));
        Assert.Equal(day.AddDays(-1), BusinessTime.DayOf(At(day, 5, 59)));
        Assert.Equal(day, BusinessTime.DayOf(At(day, 6)));
    }

    [PostgresFact]
    public async Task Gunun_Aciklari_Yetkiye_Gore_Gorunur()
    {
        var w = await SetupAsync();
        var day = await FillDayAsync(w);
        var view = await Send(w, "mudur", new DayCloseQuery(w.A, day));

        Assert.Equal(["openClocks", "pendingClocks", "noShows", "checklists", "tasks", "notes", "tomorrow"], view.Items.Select(i => i.Key));
        Assert.Equal(["elif", "kidemli"], Item(view.Items, "openClocks").Rows.Select(r => r.Text));
        Assert.Equal("Giriş 08:55", Item(view.Items, "openClocks").Rows[0].Detail);
        Assert.Equal(("kidemli", "Giriş onayı"), Item(view.Items, "pendingClocks").Rows.Select(r => (r.Text, r.Detail!)).Single());
        Assert.Equal("can", Item(view.Items, "noShows").Rows.Single().Text);
        Assert.Equal(("Kapanış", "1/2"), Item(view.Items, "checklists").Rows.Select(r => (r.Text, r.Detail!)).Single());
        Assert.Equal(["Geciken", "O günün"], Item(view.Items, "tasks").Rows.Select(r => r.Text).Order());
        Assert.Equal(["Kapı", "gizli"], Item(view.Items, "notes").Rows.Select(r => r.Text));
        var tomorrow = Item(view.Items, "tomorrow");
        Assert.Equal((true, 1, 1, "09:00", 1, 2, false), (tomorrow.Published!.Value, tomorrow.DraftCount!.Value, tomorrow.OpenShiftCount!.Value,
            tomorrow.FirstStart, tomorrow.People!.Value, tomorrow.Count, tomorrow.Ok));
        Assert.Equal(9, view.OpenCount);
        Assert.Equal((true, false), (view.CanClose, view.IsToday));

        var limited = await Send(w, "kapanisci", new DayCloseQuery(w.A, day));
        Assert.Equal(["checklists", "notes"], limited.Items.Select(i => i.Key));
        Assert.Equal((1, "Kapı"), (Item(limited.Items, "notes").Count, Item(limited.Items, "notes").Rows.Single().Text));

        await Assert.ThrowsAsync<ForbiddenAccessException>(() => Send(w, "egitmen", new DayCloseQuery(w.A, day)));
        await Assert.ThrowsAsync<ForbiddenAccessException>(() => Send(w, "elif", new DayCloseQuery(w.A, day)));
        await Assert.ThrowsAsync<ForbiddenAccessException>(() => Send(w, "mudurB", new DayCloseQuery(w.A, day)));
        await Assert.ThrowsAsync<ForbiddenAccessException>(() => Send(w, "mudurB", new CloseDayCommand(w.A, day)));
        // Başka işletme bu şubenin hiçbir kaydını görmez.
        var other = await SetupAsync();
        var foreign = await Send(other, "sahip", new DayCloseQuery(w.A, day));
        Assert.Equal(0, foreign.OpenCount);
        await Assert.ThrowsAsync<InvalidOperationException>(() => Send(other, "sahip", new CloseDayCommand(w.A, day)));
    }

    [PostgresFact]
    public async Task Gun_Kapanir_Gorev_Tasinir_Not_Duser_Yeniden_Acilir()
    {
        var w = await SetupAsync();
        var day = await FillDayAsync(w);
        await Assert.ThrowsAsync<InvalidOperationException>(() => Send(w, "mudur", new CloseDayCommand(w.A, Today.AddDays(1))));
        await Assert.ThrowsAsync<InvalidOperationException>(() => Send(w, "mudur", new CloseDayCommand(w.A, Today.AddDays(-8))));

        var closed = await Send(w, "kidemli", new CloseDayCommand(w.A, day, " yarına bak ", CarryTasks: true));
        // İki gün öncesi kapatıldı: ertesi gün (dün) de geçmiş olduğundan görevler ve not bugüne gelir.
        var due = await Db(w, db => db.Tasks.OrderBy(t => t.Title).ToDictionaryAsync(t => t.Title, t => t.DueDate!.Value));
        Assert.Equal((At(Today, 0), At(Today, 0), At(day, 0)), (due["Geciken"], due["O günün"], due["Biten"]));
        var note = await Db(w, db => db.ShiftNotes.SingleAsync(n => n.Content == "yarına bak"));
        Assert.Equal((Today, NoteCategory.Handover, w.Id["kidemli"]), (note.NoteDate, note.Category, note.CreatedByUserId!.Value));

        var view = await Send(w, "mudur", new DayCloseQuery(w.A, day));
        Assert.False(view.CanClose);
        Assert.Equal((closed.Id, "kidemli", "yarına bak", 2, 9), (view.Closed!.Id, view.Closed.ByName, view.Closed.Note, view.Closed.CarriedCount, view.Closed.OpenCount));
        Assert.Equal(2, Item(view.Closed.Items, "tasks").Count);          // taşımadan önceki hâl
        Assert.Equal("can", Item(view.Closed.Items, "noShows").Rows.Single().Text);
        Assert.Equal(0, Item(view.Items, "tasks").Count);                 // güncel durum
        var limited = await Send(w, "kapanisci", new DayCloseQuery(w.A, day));
        Assert.Equal(["checklists", "notes"], limited.Closed!.Items.Select(i => i.Key));
        Assert.Equal((2, false), (limited.Closed.OpenCount, limited.Closed.CanReopen));

        var twice = await Assert.ThrowsAsync<InvalidOperationException>(() => Send(w, "mudur", new CloseDayCommand(w.A, day)));
        Assert.Matches(@"^Bu gün zaten kapatılmış \(\d\d:\d\d, kidemli\)\.$", twice.Message);

        var history = await Send(w, "sahip", new DayCloseHistoryQuery(w.A));
        Assert.Equal(14, history.Count);
        Assert.Equal((day, true, 9), history.Where(h => h.Closed).Select(h => (h.Date, h.Closed, h.OpenCount!.Value)).Single());
        Assert.Equal(Today, history[0].Date);

        await Assert.ThrowsAsync<ForbiddenAccessException>(() => Send(w, "kapanisci", new ReopenDayCommand(closed.Id)));
        await Assert.ThrowsAsync<ForbiddenAccessException>(() => Send(w, "mudurB", new ReopenDayCommand(closed.Id)));
        var other = await SetupAsync();
        await Assert.ThrowsAsync<KeyNotFoundException>(() => Send(other, "sahip", new ReopenDayCommand(closed.Id)));
        await Send(w, "mudur", new ReopenDayCommand(closed.Id));
        Assert.True((await Send(w, "mudur", new DayCloseQuery(w.A, day))).CanClose);
        Assert.True(await Db(w, db => db.ShiftNotes.AnyAsync(n => n.Id == note.Id)));
        await Send(w, "kapanisci", new CloseDayCommand(w.A, day));

        // Kişi silinince kapanış özetinde adı kalmaz.
        await Db(w, db => db.Users.Where(u => u.Id == w.Id["can"]).ExecuteUpdateAsync(s => s.SetProperty(u => u.IsActive, false)));
        await Send(w, "sahip", new EraseStaffCommand(w.Id["can"]));
        var saved = (await Send(w, "sahip", new DayCloseQuery(w.A, day))).Closed!.Items;
        Assert.Equal(EraseStaffHandler.ErasedName, Item(saved, "noShows").Rows.Single().Text);
    }

    [PostgresFact]
    public async Task Bos_Gunde_Her_Sey_Tamam_Ve_Kapanis_Bildirim_Gondermez()
    {
        var w = await SetupAsync();
        var view = await Send(w, "sahip", new DayCloseQuery(w.A, Today));
        Assert.Equal(0, view.OpenCount);
        Assert.All(view.Items, i => Assert.True(i.Ok, i.Key));
        await Send(w, "kapanisci", new CloseDayCommand(w.A, Today));
        Assert.Empty(await Db(w, db => db.Notifications.ToListAsync()));
        var twice = await Assert.ThrowsAsync<InvalidOperationException>(() => Send(w, "sahip", new CloseDayCommand(w.A, Today)));
        Assert.StartsWith("Bugün zaten kapatılmış", twice.Message);

        // Bugünü kapatırken açık görev yarına taşınır; Görevler izni olmayan taşıyamaz.
        var task = new TaskItem { TenantId = w.Tenant, BranchId = w.A, Title = "Kalan", DueDate = At(Today, 0) };
        await Save(w, task);
        Task<DateTime?> Due() => Db(w, db => db.Tasks.Where(t => t.Id == task.Id).Select(t => t.DueDate).SingleAsync());
        async Task Reopen() => await Send(w, "sahip", new ReopenDayCommand((await Send(w, "sahip", new DayCloseQuery(w.A, Today))).Closed!.Id));
        await Reopen();
        await Send(w, "kapanisci", new CloseDayCommand(w.A, Today, CarryTasks: true));
        Assert.Equal(At(Today, 0), await Due());
        await Reopen();
        await Send(w, "kidemli", new CloseDayCommand(w.A, Today, CarryTasks: true));
        Assert.Equal(At(Today.AddDays(1), 0), await Due());
    }
}
