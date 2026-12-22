using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Services;
using Shift.Application.Features.ChecklistRuns.Check;
using Shift.Application.Features.ChecklistRuns.Get;
using Shift.Application.Features.ChecklistRuns.List;
using Shift.Application.Features.ChecklistRuns.Mine;
using Shift.Application.Features.ChecklistRuns.Start;
using Shift.Application.Features.Checklists;
using Shift.Application.Features.Checklists.Create;
using Shift.Application.Features.Checklists.Delete;
using Shift.Application.Features.Checklists.List;
using Shift.Application.Features.Checklists.Update;
using Shift.Domain.Entities;
using Shift.Infrastructure.Background;
using Shift.Infrastructure.Persistence;
using ShiftEntity = Shift.Domain.Entities.Shift;

namespace Shift.Tests;

// Vardiyaya bağlı, tekrarlayan kontrol listeleri: kime düşer, ne zaman açılır, kime haber gider.
public class ChecklistScheduleTests
{
    // Pazartesi
    private static readonly DateTime Day = new(2026, 6, 1, 0, 0, 0, DateTimeKind.Utc);
    private static readonly DateOnly D = DateOnly.FromDateTime(Day);
    private readonly Guid _t = Guid.NewGuid();
    private readonly Dictionary<string, Guid> _id = [];
    private ShiftDbContext _db = null!;
    private Guid _branch, _other, _barista, _kasiyer;

    private async Task SetupAsync(bool paid = true)
    {
        _db = new ShiftDbContext(
            new DbContextOptionsBuilder<ShiftDbContext>().UseInMemoryDatabase(Guid.NewGuid().ToString()).Options,
            new FakeTenantProvider { CurrentTenantId = _t });
        var (a, b) = (new Branch { TenantId = _t, Name = "Kadıköy" }, new Branch { TenantId = _t, Name = "Moda" });
        var (bar, kas) = (new Position { TenantId = _t, Name = "Barista" }, new Position { TenantId = _t, Name = "Kasiyer" });
        var role = new Role { Type = RoleType.Manager, Name = "m" };
        _db.AddRange(a, b, bar, kas, role, new Tenant { Id = _t, Name = "K", TrialEndsAt = DateTime.UtcNow.AddDays(paid ? 30 : -60) });
        (_branch, _other, _barista, _kasiyer) = (a.Id, b.Id, bar.Id, kas.Id);
        foreach (var n in new[] { "Ayşe", "Can", "Ege", "Müdür" })
        {
            var u = new User { TenantId = _t, FullName = n, Email = n + "@x.com", PasswordHash = "x" };
            _id[n] = u.Id;
            _db.Add(u);
            _db.UserBranches.Add(new UserBranch { TenantId = _t, UserId = u.Id, BranchId = _branch });
        }
        _db.UserRoles.Add(new UserRole { TenantId = _t, UserId = _id["Müdür"], RoleId = role.Id });
        await _db.SaveChangesAsync();
    }

    private async Task<ShiftEntity> Shift(string who, double from, double to, Guid? pos = null, DateTime? day = null, ShiftStatus status = ShiftStatus.Published)
    {
        var s = new ShiftEntity
        {
            TenantId = _t, UserId = _id[who], BranchId = _branch, PositionId = pos ?? _barista, Status = status,
            StartTime = (day ?? Day).AddHours(from), EndTime = (day ?? Day).AddHours(to)
        };
        _db.Shifts.Add(s);
        await _db.SaveChangesAsync();
        return s;
    }

    private async Task<Guid> List(ChecklistType type = ChecklistType.Opening, int days = 127, Guid? pos = null, string? due = null,
        bool notify = true, Guid? branch = null, params ChecklistItemInput[] items)
        => (await new CreateChecklistHandler(_db).Handle(new CreateChecklistCommand(type, "Açılış",
            items.Length > 0 ? items : [new("Işıklar"), new("Kasa")], days, branch, pos, due is null ? null : TimeOnly.Parse(due), notify), default)).ChecklistId;

    private Task Sweep(double hour) => ReminderSweep.RunAsync(_db, Day.AddHours(hour), default);
    private Task<List<string>> Told(NotificationType type) => _db.Notifications.Where(n => n.Type == type)
        .Join(_db.Users, n => n.UserId, u => u.Id, (n, u) => u.FullName).OrderBy(x => x).ToListAsync();
    private Task<ChecklistRun> Run() => _db.ChecklistRuns.Include(r => r.Items).SingleAsync();
    private Task<CheckChecklistItemResult> Check(ChecklistRun r, int i, bool on = true, decimal? value = null, string? skip = null)
        => new CheckChecklistItemHandler(_db, new FakeCurrentUserProvider { CurrentUserId = _id["Ayşe"] }).Handle(
            new CheckChecklistItemCommand(r.Id, r.Items.OrderBy(x => x.SortOrder).ElementAt(i).Id, on && skip is null, skip, value, skip is not null), default);

    private static DayShift S(Guid u, double from, double to, Guid? pos = null) => new(u, "x", pos ?? Guid.Empty, Day.AddHours(from), Day.AddHours(to));

    [Theory]
    [InlineData(1, "2026-06-01", true)]     // Pazartesi
    [InlineData(1, "2026-06-02", false)]
    [InlineData(64, "2026-06-07", true)]    // Pazar
    [InlineData(127, "2026-06-04", true)]
    [InlineData(0, "2026-06-01", false)]
    public void Gun_Secimi_Pazartesiden_Baslar(int days, string day, bool expected)
        => Assert.Equal(expected, ChecklistPlanner.RunsOn(days, DateOnly.Parse(day)));

    [Fact]
    public void Acilis_Ilk_Gelene_Kapanis_Son_Cikana_Duser()
    {
        var (a, b, c, d) = (Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid());
        DayShift[] day = [S(a, 8, 16), S(b, 8.25, 16), S(c, 12, 20), S(d, 16, 25)];   // d: 01:00'de biter
        ChecklistPlan P(ChecklistType type, string? due = null) => ChecklistPlanner.For(
            new Checklist { Days = 127, Type = type, DueTime = due is null ? null : TimeOnly.Parse(due) }, D, day)!;

        var open = P(ChecklistType.Opening);
        Assert.Equal([a, b], open.Assignees.Select(x => x.UserId));
        Assert.Equal((Day.AddHours(9), Day.AddHours(7), Day.AddHours(8.5)), (open.DueAt, open.OpensAt, open.RemindAt));

        var close = P(ChecklistType.Closing);
        Assert.Equal([d], close.Assignees.Select(x => x.UserId));
        Assert.Equal(Day.AddHours(25), close.DueAt);
        Assert.Equal(Day.AddHours(24.5), P(ChecklistType.Closing, "00:30").DueAt);   // gece yarısından sonrası ertesi gün

        Assert.Equal([a, b, c], P(ChecklistType.Custom, "15:00").Assignees.Select(x => x.UserId));
        Assert.Equal(4, P(ChecklistType.Custom).Assignees.Count);                    // saat yoksa o gün çalışan herkes
        Assert.Equal(Day.AddHours(8), P(ChecklistType.Opening, "07:45").RemindAt);   // işe gelmeden hatırlatılmaz
    }

    [Fact]
    public void Pozisyon_Secilince_O_Ekibe_Duser_O_Gun_Yoksa_Ortada_Kalmaz()
    {
        var (a, b, bar, kas) = (Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid());
        DayShift[] day = [S(a, 8, 16, bar), S(b, 10, 18, kas)];
        Guid[] Who(Guid pos) => ChecklistPlanner.For(new Checklist { Days = 127, PositionId = pos }, D, day)!.Assignees.Select(x => x.UserId).ToArray();
        Assert.Equal([b], Who(kas));
        Assert.Equal([a], Who(Guid.NewGuid()));
        Assert.Null(ChecklistPlanner.For(new Checklist { Days = 127 }, D, []));               // kapalı gün
        Assert.Null(ChecklistPlanner.For(new Checklist { Days = 2 }, D, day));                // başka gün
        Assert.Null(ChecklistPlanner.For(new Checklist { Days = 127, IsActive = false }, D, day));
    }

    [Fact]
    public async Task Liste_Vardiyadan_Bir_Saat_Once_Yalniz_Calisilan_Subede_Bir_Kez_Acilir()
    {
        await SetupAsync();
        await List();
        await Shift("Ayşe", 8, 16);
        await Shift("Can", 6, 16, status: ShiftStatus.Draft);   // taslak sayılmaz
        await Sweep(6.5);
        Assert.Empty(_db.ChecklistRuns);
        await Sweep(7);
        await Sweep(7.1);
        var run = await Run();
        Assert.Equal((_branch, D, (Guid?)null, _t), (run.BranchId, run.RunDate, run.StartedByUserId, run.TenantId));
        Assert.Equal(["Işıklar", "Kasa"], run.Items.OrderBy(i => i.SortOrder).Select(i => i.Text));
        Assert.All(run.Items, i => Assert.Equal(_t, i.TenantId));
    }

    [Fact]
    public async Task Gec_Yazilan_Acilis_Listesi_Elle_Baslatilan_Ve_Suresi_Biten_Isletme_Acilmaz()
    {
        await SetupAsync();
        await List();
        await List(days: 0);
        await Shift("Ayşe", 8, 16);
        await Sweep(15);
        Assert.Empty(_db.ChecklistRuns);
        Assert.Empty(await Told(NotificationType.ChecklistMissed));

        await SetupAsync(paid: false);
        await List();
        await Shift("Ayşe", 8, 16);
        await Sweep(8);
        Assert.Empty(_db.ChecklistRuns);
    }

    [Fact]
    public async Task Hatirlatma_Sahibine_Kacan_Liste_Yoneticiye_Birer_Kez_Gider()
    {
        await SetupAsync();
        await List();
        await Shift("Ayşe", 8, 16);
        await Shift("Can", 12, 20);
        await Sweep(8);
        await Sweep(8.4);
        Assert.Empty(await Told(NotificationType.ChecklistDue));
        await Sweep(8.5); await Sweep(8.6);
        Assert.Equal(["Ayşe"], await Told(NotificationType.ChecklistDue));
        await Sweep(9.4);
        Assert.Empty(await Told(NotificationType.ChecklistMissed));      // yarım saat pay
        await Sweep(9.5); await Sweep(9.6);
        Assert.Equal(["Müdür"], await Told(NotificationType.ChecklistMissed));
        Assert.Equal("Kadıköy: Açılış bitmedi, 2 madde açık kaldı (bitirme saati 09:00).",
            (await _db.Notifications.SingleAsync(n => n.Type == NotificationType.ChecklistMissed)).Message);
    }

    [Fact]
    public async Task Biten_Ya_Da_Haber_Verme_Denen_Liste_Kimseyi_Rahatsiz_Etmez()
    {
        await SetupAsync();
        await List(notify: false);
        await Shift("Ayşe", 8, 16);
        await Sweep(8);
        await Sweep(9.6);
        Assert.Empty(await Told(NotificationType.ChecklistMissed));

        await SetupAsync();
        await List();
        await Shift("Ayşe", 8, 16);
        await Sweep(8);
        var run = await Run();
        await Check(run, 0); await Check(run, 1);
        await Sweep(8.6); await Sweep(9.6);
        Assert.Empty(await Told(NotificationType.ChecklistDue));
        Assert.Empty(await Told(NotificationType.ChecklistMissed));
    }

    [Fact]
    public async Task Gece_Yarisini_Gecen_Kapanis_Ertesi_Gun_De_Izlenir()
    {
        await SetupAsync();
        await List(ChecklistType.Closing);
        await Shift("Ayşe", 16, 25);
        await Sweep(16);
        await Sweep(24.6);
        Assert.Equal(["Ayşe"], await Told(NotificationType.ChecklistDue));
        await Sweep(25.6);
        Assert.Equal(["Müdür"], await Told(NotificationType.ChecklistMissed));
        Assert.Equal(1, await _db.ChecklistRuns.CountAsync());   // dünün listesi bugüne ikinci kez açılmaz
    }

    [Fact]
    public async Task Vardiya_El_Degistirince_Liste_Yeni_Kisiye_Gecer_Izinli_Sayilmaz()
    {
        await SetupAsync();
        await List();
        var s = await Shift("Ayşe", 8, 16);
        await Shift("Ege", 8, 16);
        _db.TimeOffRequests.Add(new TimeOffRequest { TenantId = _t, UserId = _id["Ege"], StartDate = D, EndDate = D, Status = TimeOffStatus.Approved });
        await Sweep(8);
        s.UserId = _id["Can"];
        await _db.SaveChangesAsync();
        await Sweep(8.5);
        Assert.Equal(["Can"], await Told(NotificationType.ChecklistDue));
        var dto = (await new GetChecklistRunHandler(_db, null!).Handle(new GetChecklistRunQuery((await Run()).Id), default))!;
        Assert.Equal(["Can"], dto.Assignees.Select(a => a.FullName));
        Assert.Equal(Day.AddHours(9), dto.DueAt);
        var row = (await new ListChecklistRunsHandler(_db).Handle(new ListChecklistRunsQuery(_branch, null, D, D), default)).Single();
        Assert.Equal((Day.AddHours(9), 0, 2), (row.DueAt!.Value, row.CheckedCount, row.TotalCount));
    }

    [Fact]
    public async Task Bana_Dusen_Listeler_Yalniz_Vardiyama_Gore_Gelir()
    {
        await SetupAsync();
        var now = BusinessTime.Now();
        var listId = await List(ChecklistType.Custom);
        // Gece yarısına yakın çalışırken gün kaymasın: vardiya ve tur işletmenin bugününde.
        await Shift("Ayşe", 0, 23, day: now.Date);
        await new StartChecklistRunHandler(_db, new FakeCurrentUserProvider { CurrentUserId = _id["Can"] })
            .Handle(new StartChecklistRunCommand(listId, _branch, null), default);
        Task<IReadOnlyList<MyChecklistDto>> Mine(string who) => new MyChecklistsHandler(_db, new FakeCurrentUserProvider { CurrentUserId = _id[who] })
            .Handle(new MyChecklistsQuery(), default);
        Assert.Equal(("Açılış", "Kadıköy", 0, 2), ((await Mine("Ayşe")).Single() is var m ? (m.Name, m.BranchName, m.Done, m.Total) : default));
        Assert.Empty(await Mine("Can"));   // başlatmış ama bugün vardiyası yok
        var run = await Run();
        await Check(run, 0); await Check(run, 1);
        Assert.Empty(await Mine("Ayşe"));
    }

    [Fact]
    public async Task Sayi_Degersiz_Fotograf_Fotografsiz_Kapanmaz_Yapilamayan_Nedeniyle_Atlanir()
    {
        await SetupAsync();
        await List(items: [new("Kasa", ChecklistItemKind.Number, " TL "), new("Vitrin", ChecklistItemKind.Photo), new("Makine", Unit: "x")]);
        await Shift("Ayşe", 8, 16);
        await Sweep(8);
        var run = await Run();
        Assert.Equal(["TL", null, null], run.Items.OrderBy(i => i.SortOrder).Select(i => i.Unit));

        Assert.Equal("Önce değeri yaz.", (await Assert.ThrowsAsync<InvalidOperationException>(() => Check(run, 0))).Message);
        await Check(run, 0, value: 1250.5m);
        Assert.Equal("Önce fotoğraf ekle.", (await Assert.ThrowsAsync<InvalidOperationException>(() => Check(run, 1))).Message);
        _db.Attachments.Add(new Attachment
        {
            TenantId = _t, OwnerType = AttachmentOwnerType.ChecklistRunItem, OwnerId = run.Items.Single(i => i.Text == "Vitrin").Id,
            StorageKey = "k", ContentType = "image/png", FileName = "a.png"
        });
        await _db.SaveChangesAsync();
        await Check(run, 1);
        var r = await Check(run, 2, skip: "Makine bozuk");
        Assert.Equal((3, true), (r.CheckedCount, r.IsCompleted));
        Assert.Equal("Açılış kontrol listesi tamamlandı, 1 madde atlandı.",
            (await _db.Notifications.SingleAsync(n => n.Type == NotificationType.ChecklistCompleted)).Message);

        var kasa = run.Items.Single(i => i.Text == "Kasa");
        Assert.Equal(1250.5m, kasa.Value);
        await Check(run, 0, on: false);
        Assert.Null(kasa.Value);
        Assert.Null((await Run()).CompletedAt);
    }

    [Fact]
    public async Task Sablon_Degisince_Dokunulmamis_Tur_Yenilenir_Baslanmis_Tur_Kalir()
    {
        await SetupAsync();
        var id = await List();
        async Task<Guid> Open(DateOnly day, Guid? by)
        {
            var list = await _db.Checklists.Include(c => c.Items).SingleAsync(c => c.Id == id);
            var run = ChecklistPlanner.Open(list, _branch, day, by);
            _db.ChecklistRuns.Add(run);
            await _db.SaveChangesAsync();
            return run.Id;
        }
        var today = DateOnly.FromDateTime(BusinessTime.Now());
        var fresh = await Open(today, null);
        var past = await Open(today.AddDays(-1), null);
        Task Edit(int days, params ChecklistItemInput[] items) => new UpdateChecklistHandler(_db).Handle(
            new UpdateChecklistCommand(id, ChecklistType.Opening, "Yeni ad", items, days), default);
        async Task<string[]> Texts(Guid run) => await _db.ChecklistRunItems.Where(i => i.ChecklistRunId == run).OrderBy(i => i.SortOrder).Select(i => i.Text).ToArrayAsync();

        await Edit(127, new("Bir"), new("İki", ChecklistItemKind.Number, "°C"), new("Üç"));
        Assert.Equal(["Bir", "İki", "Üç"], await Texts(fresh));
        Assert.Equal(["Işıklar", "Kasa"], await Texts(past));
        Assert.All(await _db.ChecklistRunItems.ToListAsync(), i => Assert.Equal(_t, i.TenantId));

        var item = await _db.ChecklistRunItems.FirstAsync(i => i.ChecklistRunId == fresh && i.Text == "Bir");
        await new CheckChecklistItemHandler(_db, new FakeCurrentUserProvider { CurrentUserId = _id["Ayşe"] })
            .Handle(new CheckChecklistItemCommand(fresh, item.Id, true, null), default);
        await Edit(0, new ChecklistItemInput("Bambaşka"));
        Assert.Equal(["Bir", "İki", "Üç"], await Texts(fresh));   // işe başlanmış: olduğu gibi kalır
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task Silinen_Ya_Da_Gunu_Kaldirilan_Listenin_Dokunulmamis_Turu_Kalkar(bool delete)
    {
        await SetupAsync();
        var id = await List();
        var list = await _db.Checklists.Include(c => c.Items).SingleAsync();
        _db.ChecklistRuns.Add(ChecklistPlanner.Open(list, _branch, DateOnly.FromDateTime(BusinessTime.Now()), null));
        await _db.SaveChangesAsync();
        if (delete) await new DeleteChecklistHandler(_db).Handle(new DeleteChecklistCommand(id), default);
        else await new UpdateChecklistHandler(_db).Handle(new UpdateChecklistCommand(id, ChecklistType.Opening, "A", [new("x")]), default);
        Assert.Empty(await _db.ChecklistRuns.ToListAsync());
    }

    [Fact]
    public async Task Subeye_Ozel_Liste_Baska_Subede_Acilmaz_Ve_Baslatilamaz()
    {
        await SetupAsync();
        var id = await List(ChecklistType.Custom, branch: _other, pos: _kasiyer, due: "14:00");
        await Shift("Ayşe", 8, 16);
        await Sweep(9);
        Assert.Empty(_db.ChecklistRuns);
        await Assert.ThrowsAsync<InvalidOperationException>(() => new StartChecklistRunHandler(_db, new FakeCurrentUserProvider { CurrentUserId = _id["Ayşe"] })
            .Handle(new StartChecklistRunCommand(id, _branch, null), default));
        Task<IReadOnlyList<ChecklistDto>> As(string who) => new ListChecklistsHandler(_db, new FakeCurrentUserProvider { CurrentUserId = _id[who] })
            .Handle(new ListChecklistsQuery(null), default);
        var dto = (await As("Müdür")).Single();
        Assert.False(dto.CanEdit);                         // Müdür yalnız Kadıköy'e bakıyor
        await List(branch: _branch);
        await List();
        Assert.Equal([_branch], (await As("Müdür")).Where(l => l.CanEdit).Select(l => l.BranchId));
        Assert.DoesNotContain(await As("Ayşe"), l => l.CanEdit);
        _db.UserBranches.Add(new UserBranch { TenantId = _t, UserId = _id["Müdür"], BranchId = _other });
        await _db.SaveChangesAsync();
        Assert.All(await As("Müdür"), l => Assert.True(l.CanEdit));   // her şubeye bakan ortak listeyi de değiştirir
        Assert.Equal((127, "Moda", "Kasiyer", new TimeOnly(14, 0), true, 2), (dto.Days, dto.BranchName, dto.PositionName, dto.DueTime!.Value, dto.NotifyMissed, dto.Type));
        await Assert.ThrowsAsync<InvalidOperationException>(() => List(branch: Guid.NewGuid()));
        await Assert.ThrowsAsync<InvalidOperationException>(() => List(pos: Guid.NewGuid()));
    }

    [Fact]
    public void Dogrulama()
    {
        var v = new CreateChecklistValidator();
        bool Ok(int days = 0, string text = "x", int count = 1, string? unit = null, ChecklistType type = ChecklistType.Custom) => v.Validate(
            new CreateChecklistCommand(type, "A", Enumerable.Repeat(new ChecklistItemInput(text, Unit: unit), count).ToList(), days)).IsValid;
        Assert.True(Ok());          // "gün içi" türü artık kaydedilebiliyor
        Assert.True(Ok(127));
        Assert.False(Ok(128)); Assert.False(Ok(text: "")); Assert.False(Ok(count: 0)); Assert.False(Ok(count: 61));
        Assert.False(Ok(unit: "çok uzun birim")); Assert.False(Ok(type: (ChecklistType)3));
        var c = new CheckChecklistItemValidator();
        bool Check(bool on, string? note, bool skip) => c.Validate(new CheckChecklistItemCommand(Guid.NewGuid(), Guid.NewGuid(), on, note, null, skip)).IsValid;
        Assert.True(Check(false, "bozuk", true));
        Assert.False(Check(false, " ", true)); Assert.False(Check(true, "x", true)); Assert.False(Check(true, new string('x', 201), false));
    }
}
