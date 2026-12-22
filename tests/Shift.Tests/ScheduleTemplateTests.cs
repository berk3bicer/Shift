using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Services;
using Shift.Application.Features.ScheduleTemplates;
using Shift.Application.Features.Shifts.CopyWeek;
using Shift.Application.Features.Shifts.Delete;
using Shift.Application.Features.Shifts.PublishWeek;
using Shift.Domain.Entities;
using Shift.Infrastructure.Persistence;
using ShiftEntity = Shift.Domain.Entities.Shift;

namespace Shift.Tests;

// Haftalık şablon ve onunla aynı doldurma kurallarını kullanan hafta kopyalama.
public class ScheduleTemplateTests
{
    private static readonly DateTime Mon = new(2027, 3, 1, 0, 0, 0, DateTimeKind.Utc);
    private static readonly DateTime Next = Mon.AddDays(7);

    private readonly string _dbName = Guid.NewGuid().ToString();
    private readonly FakeCurrentUserProvider _cu = new();
    private ShiftDbContext _db = null!;
    private Guid _tenant, _a, _b, _barista, _kasiyer, _owner, _mgr;
    private User _ali = null!, _veli = null!;

    private ShiftDbContext Open(Guid tenant) => new(
        new DbContextOptionsBuilder<ShiftDbContext>().UseInMemoryDatabase(_dbName).Options,
        new FakeTenantProvider { CurrentTenantId = tenant });

    private async Task SetupAsync()
    {
        _tenant = Guid.NewGuid();
        _db = Open(_tenant);
        var (a, b) = (new Branch { Name = "A" }, new Branch { Name = "B" });
        var (barista, kasiyer) = (new Position { Name = "Barista" }, new Position { Name = "Kasiyer" });
        var (ownerRole, mgrRole) = (new Role { Type = RoleType.Owner, Name = "O" }, new Role { Type = RoleType.Manager, Name = "M" });
        User U(string n) => new() { FullName = n, Email = n + Guid.NewGuid() + "@x.com", PasswordHash = "x", IsActive = true };
        var (o, m) = (U("Sahip"), U("Yonetici"));
        (_ali, _veli) = (U("Ali"), U("Veli"));
        _db.AddRange(a, b, barista, kasiyer, ownerRole, mgrRole, o, m, _ali, _veli);
        _db.UserRoles.AddRange(new UserRole { UserId = o.Id, RoleId = ownerRole.Id }, new UserRole { UserId = m.Id, RoleId = mgrRole.Id });
        foreach (var u in new[] { m, _ali, _veli }) _db.UserBranches.Add(new UserBranch { UserId = u.Id, BranchId = a.Id });
        await _db.SaveChangesAsync();
        (_a, _b, _barista, _kasiyer, _owner, _mgr) = (a.Id, b.Id, barista.Id, kasiyer.Id, o.Id, m.Id);
        _cu.CurrentUserId = _owner;
    }

    private async Task<ShiftEntity> Add(Guid? user, DateTime week, int day, double start, double hours,
        ShiftStatus status = ShiftStatus.Published, Guid? branch = null, Guid? position = null, string? notes = null)
    {
        var s = new ShiftEntity
        {
            BranchId = branch ?? _a, PositionId = position ?? _barista, UserId = user, Status = status, Notes = notes,
            StartTime = week.AddDays(day).AddHours(start), EndTime = week.AddDays(day).AddHours(start + hours)
        };
        _db.Shifts.Add(s);
        await _db.SaveChangesAsync();
        return s;
    }

    private ScheduleTemplateHandlers H => new(_db, new ShiftRuleChecker(_db), _cu);
    private static DateOnly D(DateTime d) => DateOnly.FromDateTime(d);
    private Task<Guid> Save(string name = "Kış haftası", Guid? overwrite = null, DateTime? week = null)
        => H.Handle(new SaveScheduleTemplateCommand(_a, D(week ?? Mon), name, overwrite), default);
    private Task<FillResult> Apply(Guid id, DateTime? week = null) => H.Handle(new ApplyScheduleTemplateCommand(id, D(week ?? Next)), default);
    private Task<FillResult> Copy() => new CopyWeekHandler(_db, new ShiftRuleChecker(_db), _cu).Handle(new CopyWeekCommand(_a, D(Mon), D(Next)), default);
    private Task<List<ShiftEntity>> Week(DateTime week) => _db.Shifts.AsNoTracking()
        .Where(s => s.BranchId == _a && s.StartTime >= week && s.StartTime < week.AddDays(7)).OrderBy(s => s.StartTime).ToListAsync();

    [Fact]
    public async Task Kaydet_Uygula_Gunleri_Saatleri_Ve_Kisileri_Aynen_Taslak_Acar()
    {
        await SetupAsync();
        await Add(_ali.Id, Mon, 0, 8, 8, notes: "14:00 rezervasyon");
        await Add(_veli.Id, Mon, 6, 20, 9);                      // Pazar gecesi, ertesi haftaya taşar
        await Add(null, Mon, 2, 9.5, 6.5, position: _kasiyer);
        await Add(_ali.Id, Mon, 1, 8, 8, branch: _b);            // başka şube, şablona girmez
        await Add(_ali.Id, Next.AddDays(7), 0, 8, 8);            // başka hafta

        var id = await Save("  Kış haftası ");
        var t = Assert.Single(await H.Handle(new ListScheduleTemplatesQuery(_a), default));
        Assert.Equal(("Kış haftası", 3, 2, 1, 23.5m), (t.Name, t.ShiftCount, t.PersonCount, t.OpenCount, t.Hours));
        Assert.Empty(await H.Handle(new ListScheduleTemplatesQuery(_b), default));

        var r = await Apply(id);
        Assert.Equal((3, 0), (r.Copied, r.Skipped));
        Assert.Empty(r.Warnings);
        var week = await Week(Next);
        Assert.All(week, s => Assert.Equal((ShiftStatus.Draft, null), (s.Status, s.Notes)));   // o güne ait not taşınmaz
        Assert.Equal([_ali.Id, null, _veli.Id], week.Select(s => s.UserId));
        Assert.Equal((Next.AddDays(6).AddHours(20), Next.AddDays(7).AddHours(5)), (week[2].StartTime, week[2].EndTime));
        Assert.Equal((Next.AddDays(2).AddHours(9.5), _kasiyer), (week[1].StartTime, week[1].PositionId));
        Assert.Empty(await _db.Notifications.ToListAsync());     // taslak, ekibe haber gitmez
    }

    [Fact]
    public async Task Iki_Kez_Uygulamak_Yinelenen_Vardiya_Acmaz()
    {
        await SetupAsync();
        await Add(_ali.Id, Mon, 0, 8, 8);
        await Add(null, Mon, 0, 9, 8);
        await Add(null, Mon, 0, 9, 8);   // aynı saatte iki açık barista: ikisi de gerekli
        var id = await Save();
        Assert.Equal(3, (await Apply(id)).Copied);
        var again = await Apply(id);
        Assert.Equal((0, 3), (again.Copied, again.Skipped));
        Assert.Equal(3, (await Week(Next)).Count);

        // Açık vardiyalardan birine kişi atanınca ihtiyaç karşılanmış sayılır.
        var open = await _db.Shifts.FirstAsync(s => s.StartTime == Next.AddHours(9));
        open.UserId = _veli.Id;
        await _db.SaveChangesAsync();
        Assert.Equal(0, (await Apply(id)).Copied);

        _db.Shifts.Remove(open);
        await _db.SaveChangesAsync();
        Assert.Equal(1, (await Apply(id)).Copied);   // yalnız eksik olan eklenir
    }

    [Fact]
    public async Task Izinli_Ayrilmis_Ve_Baska_Subedeki_Kisinin_Vardiyasi_Acik_Birakilir()
    {
        await SetupAsync();
        await Add(_ali.Id, Mon, 0, 8, 8); await Add(_ali.Id, Mon, 1, 8, 8); await Add(_ali.Id, Mon, 4, 8, 8);
        await Add(_veli.Id, Mon, 0, 8, 8, position: _kasiyer); await Add(_veli.Id, Mon, 3, 8, 8, position: _kasiyer);
        var id = await Save();
        _db.TimeOffRequests.AddRange(
            new TimeOffRequest { UserId = _ali.Id, StartDate = D(Next), EndDate = D(Next.AddDays(1)), Status = TimeOffStatus.Approved },
            new TimeOffRequest { UserId = _ali.Id, StartDate = D(Next.AddDays(4)), EndDate = D(Next.AddDays(4)), Status = TimeOffStatus.Pending });
        await _db.SaveChangesAsync();
        await Add(_veli.Id, Next, 3, 12, 8, branch: _b);   // o gün diğer şubede

        var r = await Apply(id);
        Assert.Equal((5, 0), (r.Copied, r.Skipped));
        Assert.Equal(["Ali izinli: 2 vardiyası açık bırakıldı.", "Veli o saatte başka şubede: 1 vardiyası açık bırakıldı."], r.Warnings);
        Assert.Equal(2, (await Week(Next)).Count(s => s.UserId != null));   // onaysız izin engel değil

        _ali.IsActive = false;
        _veli.IsActive = false; _veli.PasswordHash = "";   // davet bekleyen: ayrılmış sayılmaz
        await _db.SaveChangesAsync();
        r = await Apply(id, Next.AddDays(7));
        Assert.Equal("Ali artık ekipte değil: 3 vardiyası açık bırakıldı.", Assert.Single(r.Warnings));
        Assert.Equal(2, (await Week(Next.AddDays(7))).Count(s => s.UserId == _veli.Id));
    }

    [Fact]
    public async Task Ayni_Subede_O_Saatte_Vardiyasi_Olan_Atlanir_Nedeni_Yazilir()
    {
        await SetupAsync();
        await Add(_ali.Id, Mon, 0, 8, 8);
        await Add(_veli.Id, Mon, 0, 8, 8);
        var id = await Save();
        await Add(_ali.Id, Next, 0, 10, 8);
        var r = await Apply(id);
        Assert.Equal((1, 1), (r.Copied, r.Skipped));
        Assert.Equal("Ali: o saatte zaten vardiyası var.", Assert.Single(r.Reasons));
    }

    [Fact]
    public async Task Musaitlik_Uyarisi_Kisi_Adiyla_Doner_Vardiya_Yine_Acilir()
    {
        await SetupAsync();
        await Add(_ali.Id, Mon, 0, 8, 8);
        var id = await Save();
        _db.Availabilities.Add(new Availability { UserId = _ali.Id, DayOfWeek = DayOfWeek.Monday, StartTime = new(9, 0), EndTime = new(12, 0), Status = AvailabilityStatus.Approved });
        await _db.SaveChangesAsync();
        var r = await Apply(id);
        Assert.Equal(1, r.Copied);
        Assert.StartsWith("Ali, 8 Mart Pazartesi: Personel bu saatte müsait değil", Assert.Single(r.Warnings));
        Assert.Equal(_ali.Id, (await Week(Next))[0].UserId);
    }

    [Fact]
    public async Task Kapali_Pozisyon_Atlanir_Sube_Disi_Kisiyi_Yalniz_Sahip_Yazar()
    {
        await SetupAsync();
        await Add(_ali.Id, Mon, 0, 8, 8);
        await Add(_veli.Id, Mon, 0, 8, 8, position: _kasiyer);
        var id = await Save();
        (await _db.Positions.FindAsync(_kasiyer))!.IsActive = false;
        _db.UserBranches.Remove(await _db.UserBranches.FirstAsync(u => u.UserId == _ali.Id));
        await _db.SaveChangesAsync();

        _cu.CurrentUserId = _mgr;
        var r = await Apply(id);
        Assert.Equal("Kasiyer pozisyonu kapalı olduğu için vardiyası atlandı.", Assert.Single(r.Reasons));
        Assert.Equal("Ali bu şubede çalışmıyor: 1 vardiyası açık bırakıldı.", Assert.Single(r.Warnings));

        _cu.CurrentUserId = _owner;
        Assert.Empty((await Apply(id, Next.AddDays(7))).Warnings);
        Assert.Equal(_ali.Id, Assert.Single(await Week(Next.AddDays(7))).UserId);
    }

    [Fact]
    public async Task Uzerine_Kaydet_Icerigi_Degistirir_Eskisi_Kalmaz()
    {
        await SetupAsync();
        await Add(_ali.Id, Mon, 0, 8, 8);
        await Add(_ali.Id, Mon, 1, 8, 8);
        var id = await Save();
        await Add(_veli.Id, Next, 5, 10, 6);
        Assert.Equal(id, await Save("Yaz haftası", id, Next));
        var t = Assert.Single(await H.Handle(new ListScheduleTemplatesQuery(_a), default));
        Assert.Equal(("Yaz haftası", 1, 6m), (t.Name, t.ShiftCount, t.Hours));
        Assert.Equal(1, await _db.ScheduleTemplateItems.CountAsync());
        // Şablon başka şubenin haftasıyla ezilemez.
        await Add(_ali.Id, Mon, 3, 8, 8, branch: _b);
        await Assert.ThrowsAsync<KeyNotFoundException>(() => H.Handle(new SaveScheduleTemplateCommand(_b, D(Mon), "x", id), default));
    }

    [Fact]
    public async Task Ad_Kurallari_Bos_Hafta_Ve_Sinir()
    {
        await SetupAsync();
        await Assert.ThrowsAsync<InvalidOperationException>(() => Save());   // boş hafta
        await Add(_ali.Id, Mon, 0, 8, 8);
        var id = await Save("KIŞ İZNİ");
        await Assert.ThrowsAsync<InvalidOperationException>(() => Save("kış izni "));   // Türkçe büyük-küçük harf
        var other = await Save("Bayram");
        await Assert.ThrowsAsync<InvalidOperationException>(() => H.Handle(new RenameScheduleTemplateCommand(other, "Kış İzni"), default));
        await H.Handle(new RenameScheduleTemplateCommand(id, "kış izni"), default);   // kendi adının yazımını düzeltmek serbest
        for (var i = 2; i < ScheduleTemplateHandlers.MaxPerBranch; i++) await Save("Ş" + i);
        await Assert.ThrowsAsync<InvalidOperationException>(() => Save("fazla"));

        var v = new SaveScheduleTemplateValidator();
        Assert.False(v.Validate(new SaveScheduleTemplateCommand(_a, D(Mon), "  ")).IsValid);
        Assert.False(v.Validate(new SaveScheduleTemplateCommand(_a, D(Mon), new string('a', 61))).IsValid);
        Assert.False(v.Validate(new SaveScheduleTemplateCommand(_a, D(Mon.AddDays(1)), "a")).IsValid);
        Assert.False(new ApplyScheduleTemplateValidator().Validate(new ApplyScheduleTemplateCommand(id, D(Mon.AddDays(2)))).IsValid);
    }

    [Fact]
    public async Task Silmek_Acilmis_Vardiyalara_Dokunmaz_Baska_Isletme_Goremez()
    {
        await SetupAsync();
        await Add(_ali.Id, Mon, 0, 8, 8);
        var id = await Save();
        await Apply(id);

        await using (var other = Open(Guid.NewGuid()))
        {
            var h = new ScheduleTemplateHandlers(other, new ShiftRuleChecker(other), _cu);
            Assert.Empty(await h.Handle(new ListScheduleTemplatesQuery(_a), default));
            await Assert.ThrowsAsync<KeyNotFoundException>(() => h.Handle(new ApplyScheduleTemplateCommand(id, D(Next)), default));
            await Assert.ThrowsAsync<KeyNotFoundException>(() => h.Handle(new DeleteScheduleTemplateCommand(id), default));
        }

        await H.Handle(new DeleteScheduleTemplateCommand(id), default);
        Assert.Equal(0, await _db.ScheduleTemplateItems.CountAsync());
        Assert.Single(await Week(Next));
        await Assert.ThrowsAsync<KeyNotFoundException>(() => Apply(id));
    }

    [Fact]
    public async Task Geri_Al_Yalniz_Eklenen_Taslaklari_Siler()
    {
        await SetupAsync();
        await Add(_ali.Id, Mon, 0, 8, 8); await Add(_veli.Id, Mon, 1, 8, 8);
        var id = await Save();
        var kept = await Add(_ali.Id, Next, 5, 8, 8, ShiftStatus.Draft);   // elle eklenmişti
        var r = await Apply(id);
        (await _db.Shifts.FindAsync(r.ShiftIds[0]))!.Status = ShiftStatus.Published;   // bu arada yayınlandı
        await _db.SaveChangesAsync();
        var h = new DeleteDraftsHandler(_db);
        Assert.Equal(0, await h.Handle(new DeleteDraftsCommand(_b, r.ShiftIds), default));   // başka şube adına silinemez
        Assert.Equal(1, await h.Handle(new DeleteDraftsCommand(_a, r.ShiftIds), default));
        Assert.Equal([r.ShiftIds[0], kept.Id], (await Week(Next)).Select(s => s.Id));
        Assert.False(new DeleteDraftsValidator().Validate(new DeleteDraftsCommand(_a, [])).IsValid);
    }

    // ── Hafta kopyalama aynı kuralları kullanır ──

    [Fact]
    public async Task Kopyalama_Havuzdaki_Ve_Ayni_Saatteki_Acik_Vardiyalari_Kaybetmez()
    {
        await SetupAsync();
        await Add(null, Mon, 0, 9, 8); await Add(null, Mon, 0, 9, 8);
        await Add(_ali.Id, Mon, 1, 8, 8, ShiftStatus.UpForGrabs, notes: "tatlı günü");
        await Add(_veli.Id, Mon, 2, 8, 8);
        _veli.IsActive = false;
        await _db.SaveChangesAsync();
        var r = await Copy();
        Assert.Equal((4, 0), (r.Copied, r.Skipped));
        Assert.Equal("Veli artık ekipte değil: 1 vardiyası açık bırakıldı.", Assert.Single(r.Warnings));
        var week = await Week(Next);
        Assert.Equal((_ali.Id, "tatlı günü", ShiftStatus.Draft), (week[2].UserId, week[2].Notes, week[2].Status));
        Assert.Equal((0, 4), ((await Copy()).Copied, (await Copy()).Skipped));
    }

    [Theory]
    [InlineData(0, true)] [InlineData(3, true)] [InlineData(7, true)] [InlineData(14, true)]
    [InlineData(1, false)] [InlineData(-3, false)]
    public void Hatirlatma_Gunu_Dogrulamasi(int days, bool valid)
        => Assert.Equal(valid, new UpdatePublishReminderValidator().Validate(new UpdatePublishReminderCommand(days)).IsValid);
}
