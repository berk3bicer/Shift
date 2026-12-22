using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Services;
using Shift.Application.Features.ChecklistRuns.Check;
using Shift.Application.Features.ChecklistRuns.Correct;
using Shift.Application.Features.ChecklistRuns.Get;
using Shift.Application.Features.ChecklistRuns.List;
using Shift.Application.Features.ChecklistRuns.Logbook;
using Shift.Application.Features.ChecklistRuns.Start;
using Shift.Application.Features.Checklists;
using Shift.Application.Features.Checklists.Create;
using Shift.Application.Features.Checklists.Delete;
using Shift.Application.Features.Checklists.List;
using Shift.Application.Features.Checklists.Update;
using Shift.Domain.Entities;
using Shift.Infrastructure.Persistence;

namespace Shift.Tests;

// Sıcaklık ve hijyen defteri: sınır, düzeltme notu, silinemeyen ölçüm ve döküm.
public class HygieneLogbookTests
{
    private readonly Guid _t = Guid.NewGuid();
    private readonly DateOnly _today = DateOnly.FromDateTime(BusinessTime.Now());
    private ShiftDbContext _db = null!;
    private Guid _branch, _other, _staff, _manager;

    private async Task<ChecklistRun> SetupAsync(params ChecklistItemInput[] items)
    {
        _db = new ShiftDbContext(
            new DbContextOptionsBuilder<ShiftDbContext>().UseInMemoryDatabase(Guid.NewGuid().ToString()).Options,
            new FakeTenantProvider { CurrentTenantId = _t });
        var (a, b) = (new Branch { TenantId = _t, Name = "Kadıköy", Address = "Moda Cd. 1" }, new Branch { TenantId = _t, Name = "Moda" });
        var role = new Role { Type = RoleType.Manager, Name = "m" };
        var staff = new User { TenantId = _t, FullName = "Ayşe", Email = "a@x.com", PasswordHash = "x" };
        var manager = new User { TenantId = _t, FullName = "Müdür", Email = "m@x.com", PasswordHash = "x" };
        _db.AddRange(a, b, role, staff, manager, new Tenant { Id = _t, Name = "Kafe K" },
            new UserBranch { TenantId = _t, UserId = staff.Id, BranchId = a.Id }, new UserBranch { TenantId = _t, UserId = manager.Id, BranchId = a.Id },
            new UserRole { TenantId = _t, UserId = manager.Id, RoleId = role.Id });
        await _db.SaveChangesAsync();
        (_branch, _other, _staff, _manager) = (a.Id, b.Id, staff.Id, manager.Id);
        await Create(true, items.Length > 0 ? items : [Fridge, new("Tezgâh silindi")]);
        return await Start(_today);
    }

    private static ChecklistItemInput Fridge => new("Süt dolabı", ChecklistItemKind.Number, "°C", 0, 5);
    private FakeCurrentUserProvider As(Guid u) => new() { CurrentUserId = u };
    private Task Create(bool logbook, params ChecklistItemInput[] items) => new CreateChecklistHandler(_db)
        .Handle(new CreateChecklistCommand(ChecklistType.Opening, "Sıcaklık", items, InLogbook: logbook), default);

    private async Task<ChecklistRun> Start(DateOnly day)
    {
        var list = await _db.Checklists.OrderByDescending(c => c.CreatedAt).FirstAsync();
        var r = await new StartChecklistRunHandler(_db, As(_staff)).Handle(new StartChecklistRunCommand(list.Id, _branch, day), default);
        return await _db.ChecklistRuns.Include(x => x.Items).SingleAsync(x => x.Id == r.RunId);
    }

    private static ChecklistRunItem Item(ChecklistRun r, int i = 0) => r.Items.OrderBy(x => x.SortOrder).ElementAt(i);
    private Task<CheckChecklistItemResult> Measure(ChecklistRun r, decimal? v, bool on = true, Guid? by = null, int i = 0)
        => new CheckChecklistItemHandler(_db, As(by ?? _staff)).Handle(new CheckChecklistItemCommand(r.Id, Item(r, i).Id, on, null, v), default);
    private Task Correct(ChecklistRun r, string note) => new CorrectReadingHandler(_db).Handle(new CorrectReadingCommand(r.Id, Item(r).Id, note), default);
    private Task<LogbookDto> Book(DateOnly? from = null, Guid? branch = null)
        => new LogbookHandler(_db).Handle(new LogbookQuery(branch ?? _branch, from ?? _today, _today), default);
    private Task<List<Notification>> Alerts() => _db.Notifications.Where(n => n.Type == NotificationType.LimitExceeded).ToListAsync();

    [Theory]
    [InlineData(5, 0.0, 5.0, false)]    // sınırın kendisi içeridedir
    [InlineData(0, 0.0, 5.0, false)]
    [InlineData(5.1, 0.0, 5.0, true)]
    [InlineData(-0.1, 0.0, 5.0, true)]
    [InlineData(-25, null, -18.0, false)]
    [InlineData(-17, null, -18.0, true)]
    [InlineData(60, 63.0, null, true)]
    [InlineData(900, null, null, false)]
    public void Sinir(double value, double? min, double? max, bool expected)
        => Assert.Equal(expected, Measurements.IsOut((decimal)value, (decimal?)min, (decimal?)max));

    [Fact]
    public void Sinir_Metni()
    {
        Assert.Equal("0 ile 5 °C arası", Measurements.Limits(0, 5, "°C"));
        Assert.Equal("en çok -18 °C", Measurements.Limits(null, -18, "°C"));
        Assert.Equal("en az 63,5", Measurements.Limits(63.5m, null, null));
        Assert.Equal("1.250,5 TL", Measurements.Format(1250.50m, "TL"));
    }

    [Fact]
    public async Task Sinir_Disi_Olcum_Kaydedilir_Is_Durmaz_Yoneticiye_Bir_Kez_Haber_Gider()
    {
        var run = await SetupAsync();
        await Measure(run, 9);
        await Measure(run, 8.456m);
        var n = Assert.Single(await Alerts());
        Assert.Equal((_manager, "Kadıköy: Süt dolabı, ölçülen 9 °C (sınır 0 ile 5 °C arası)."), (n.UserId, n.Message));
        Assert.True((await Measure(run, null, i: 1)).IsCompleted);   // not yazılmadan da liste biter
        Assert.Equal(1, (await new ListChecklistRunsHandler(_db).Handle(new ListChecklistRunsQuery(_branch, null, _today, _today), default)).Single().OutCount);

        await Measure(run, 4);
        Assert.Equal(0, (await new ListChecklistRunsHandler(_db).Handle(new ListChecklistRunsQuery(_branch, null, _today, _today), default)).Single().OutCount);
        await Measure(run, 7);   // düzeldikten sonra yeniden çıktı: yeni olay
        Assert.Equal(2, (await Alerts()).Count);
        Assert.Equal([9m, 8.46m, 4m, 7m], (await Book()).Runs.Single().Items[0].Readings.Select(r => r.Value));
    }

    [Fact]
    public async Task Olcen_Yonetici_Kendine_Haber_Gondermez_Sinirsiz_Sayi_Haber_Dogurmaz()
    {
        var run = await SetupAsync(Fridge, new("Kasa", ChecklistItemKind.Number, "TL"));
        await Measure(run, 9, by: _manager);
        await Measure(run, 999_999, i: 1);
        Assert.Empty(await Alerts());
    }

    [Fact]
    public async Task Duzeltme_Notu_Bir_Kez_Yazilir_Bekleyen_Yoksa_Reddedilir()
    {
        var run = await SetupAsync();
        await Measure(run, 4);
        await Assert.ThrowsAsync<InvalidOperationException>(() => Correct(run, "gereksiz"));
        await Measure(run, 9);
        await Correct(run, " Kapı aralıktı, kapattım ");
        await Assert.ThrowsAsync<InvalidOperationException>(() => Correct(run, "üstüne yaz"));
        var dto = (await new GetChecklistRunHandler(_db, null!).Handle(new GetChecklistRunQuery(run.Id), default))!.Items[0];
        Assert.Equal((0m, 5m, 9m), (dto.Min, dto.Max, dto.Value));
        Assert.Equal([(4m, false, null), (9m, true, "Kapı aralıktı, kapattım")], dto.Readings.Select(r => (r.Value, r.IsOut, r.Correction)));
        Assert.All(dto.Readings, r => Assert.Equal("Ayşe", r.ByName));
        // Başka turun kimliğiyle not yazılamaz.
        await Measure(run, 9);
        await Assert.ThrowsAsync<InvalidOperationException>(() => new CorrectReadingHandler(_db)
            .Handle(new CorrectReadingCommand(Guid.NewGuid(), Item(run).Id, "x"), default));
    }

    [Fact]
    public async Task Olcum_Isaret_Kalkinca_Sablon_Degisince_Ve_Liste_Silinince_De_Durur()
    {
        var run = await SetupAsync(Fridge);
        await Measure(run, 9);
        await Measure(run, null, on: false);
        Assert.Null(Item(run).Value);
        var list = await _db.Checklists.SingleAsync();
        await new UpdateChecklistHandler(_db).Handle(new UpdateChecklistCommand(list.Id, ChecklistType.Opening, "Başka", [new("x")]), default);
        await new DeleteChecklistHandler(_db).Handle(new DeleteChecklistCommand(list.Id), default);
        var item = (await Book()).Runs.Single().Items.Single();   // deftere yaz kapatılsa da geçmiş defterde kalır
        Assert.Equal(("Süt dolabı", false), (item.Text, item.IsChecked));
        Assert.Equal(9m, Assert.Single(item.Readings).Value);
    }

    [Fact]
    public async Task Defterde_Gecmis_Gun_Kapanir_Dun_Acik_Kalir_Diger_Listeler_Etkilenmez()
    {
        await SetupAsync();
        await Assert.ThrowsAsync<InvalidOperationException>(() => Start(_today.AddDays(-2)));
        var yesterday = await Start(_today.AddDays(-1));
        await Measure(yesterday, 9);
        yesterday.RunDate = _today.AddDays(-2);
        await _db.SaveChangesAsync();
        await Assert.ThrowsAsync<InvalidOperationException>(() => Measure(yesterday, 4));
        await Assert.ThrowsAsync<InvalidOperationException>(() => Correct(yesterday, "sonradan"));

        await Create(false, new ChecklistItemInput("Masa"));
        var plain = await Start(_today.AddDays(-5));
        Assert.True((await Measure(plain, null)).IsCompleted);
    }

    [Fact]
    public async Task Dokum_Yalniz_Defterlik_Listeyi_Subeyi_Ve_Araligi_Verir()
    {
        var run = await SetupAsync();
        await new CheckChecklistItemHandler(_db, As(_staff)).Handle(new CheckChecklistItemCommand(run.Id, Item(run, 1).Id, false, "Bez yok", null, true), default);
        await Create(false, new ChecklistItemInput("Masa"));
        await Start(_today);
        var book = await Book();
        Assert.Equal(("Kafe K", "Kadıköy", "Moda Cd. 1"), (book.BusinessName, book.BranchName, book.BranchAddress));
        var items = Assert.Single(book.Runs).Items;
        Assert.Equal((true, "Bez yok", "Ayşe"), (items[1].IsSkipped, items[1].Note, items[1].ByName));
        Assert.Empty((await Book(branch: _other)).Runs);
        Assert.Empty((await new LogbookHandler(_db).Handle(new LogbookQuery(_branch, _today.AddDays(-9), _today.AddDays(-1)), default)).Runs);
        var saved = (await new ListChecklistsHandler(_db, As(_manager)).Handle(new ListChecklistsQuery(null), default)).Single(l => l.InLogbook);
        Assert.Equal((0m, 5m), (saved.Items[0].Min, saved.Items[0].Max));
    }

    [Fact]
    public async Task Sinir_Yalniz_Sayi_Maddesinde_Saklanir()
    {
        var run = await SetupAsync(new ChecklistItemInput("İşaret", ChecklistItemKind.Check, null, 1, 2));
        Assert.Equal(((decimal?)null, (decimal?)null), (Item(run).Min, Item(run).Max));
    }

    [Fact]
    public void Dogrulama()
    {
        bool Ok(decimal? min, decimal? max) => new CreateChecklistValidator().Validate(
            new CreateChecklistCommand(ChecklistType.Opening, "A", [new("x", ChecklistItemKind.Number, "°C", min, max)])).IsValid;
        Assert.True(Ok(null, null)); Assert.True(Ok(0, 5)); Assert.True(Ok(5, 5)); Assert.True(Ok(null, -18));
        Assert.False(Ok(5, 0)); Assert.False(Ok(null, 99_999_999));
        bool Range(int days) => new LogbookValidator().Validate(new LogbookQuery(Guid.NewGuid(), _today, _today.AddDays(days))).IsValid;
        Assert.True(Range(0)); Assert.True(Range(92)); Assert.False(Range(93)); Assert.False(Range(-1));
        bool Note(string n) => new CorrectReadingValidator().Validate(new CorrectReadingCommand(Guid.NewGuid(), Guid.NewGuid(), n)).IsValid;
        Assert.True(Note("kapattım")); Assert.False(Note(" ")); Assert.False(Note(new string('x', 201)));
    }
}
