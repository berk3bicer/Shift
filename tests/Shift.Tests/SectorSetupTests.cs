using System.Globalization;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Authorization;
using Shift.Application.Common.Exceptions;
using Shift.Application.Features.Checklists;
using Shift.Application.Features.Checklists.Create;
using Shift.Application.Features.Setup;
using Shift.Application.Features.Setup.Sectors;
using Shift.Application.Features.Tasks.Favorites;
using Shift.Application.Features.Training;
using Shift.Domain.Entities;
using Shift.Infrastructure.Persistence;

namespace Shift.Tests;

// Sektöre göre hazır kurulum: paket içeriği, uygulama ve yetki.
public class SectorSetupTests
{
    private readonly string _dbName = Guid.NewGuid().ToString();
    private readonly FakeTenantProvider _tp = new();
    private readonly FakeCurrentUserProvider _cu = new();
    private ShiftDbContext _db = null!;
    private readonly Dictionary<RoleType, Guid> _people = new();

    private ShiftDbContext Open(Guid tenant) => new(
        new DbContextOptionsBuilder<ShiftDbContext>().UseInMemoryDatabase(_dbName).Options,
        new FakeTenantProvider { CurrentTenantId = tenant });

    private async Task SetupAsync()
    {
        var tenant = new Tenant { Name = "İşletme", Type = BusinessType.Cafe };
        _tp.CurrentTenantId = tenant.Id;
        _db = Open(tenant.Id);
        _db.Add(tenant);
        foreach (var type in new[] { RoleType.Owner, RoleType.Manager, RoleType.Staff })
        {
            var user = new User { FullName = type.ToString(), Email = $"{type}@x.com", PasswordHash = "x", IsActive = true };
            var role = new Role { Type = type, Name = type.ToString() };
            _db.AddRange(user, role, new UserRole { UserId = user.Id, RoleId = role.Id });
            _people[type] = user.Id;
        }
        await _db.SaveChangesAsync();
    }

    private Task<SectorPackDto> Get(int? type = null) => new SectorSetupHandlers(_db, _tp).Handle(new SectorPackQuery(type), default);
    private Task<ApplySectorPackResult> Apply(ApplySectorPackCommand c) => new SectorSetupHandlers(_db, _tp).Handle(c, default);

    private static ApplySectorPackCommand All(SectorPack p) => new((int)p.Type, p.Positions,
        p.Lists.Select(l => l.Name).ToList(), p.Tasks.Select(t => t.Title).ToList(), p.Cards.Select(c => c.Title).ToList());

    private static SectorPack Restaurant => SectorCatalog.For(BusinessType.Restaurant);

    // ── Katalog ──

    [Fact]
    public void Her_Paket_Kaydedilebilir()
    {
        var tr = StringComparer.Create(CultureInfo.GetCultureInfo("tr-TR"), true);
        void Unique(IEnumerable<string> names) => Assert.Equal(names.Count(), names.Distinct(tr).Count());

        foreach (var p in SectorCatalog.All)
        {
            Assert.InRange(p.Positions.Count, 1, ApplySectorPackValidator.MaxPositions);
            Assert.All(p.Positions, n => Assert.InRange(n.Trim().Length, 1, 100));
            Unique(p.Positions);
            Unique(p.Lists.Select(l => l.Name));
            Unique(p.Tasks.Select(t => t.Title));
            Unique(p.Cards.Select(c => c.Title));
            Assert.All(p.Lists.Select(l => l.Position).Concat(p.Tasks.Select(t => t.Position)).Concat(p.Cards.Select(c => c.Position)),
                name => Assert.True(name is null || p.Positions.Contains(name), $"{p.Name}: {name}"));

            var lists = new CreateChecklistValidator();
            Assert.All(p.Lists, l => Assert.True(lists.Validate(new CreateChecklistCommand(l.Type, l.Name,
                l.Items.Select(i => new ChecklistItemInput(i.Text, i.Unit is null ? ChecklistItemKind.Check : ChecklistItemKind.Number, i.Unit)).ToList(),
                l.Days, InLogbook: l.InLogbook)).IsValid, $"{p.Name}: {l.Name}"));
            var cards = new SaveTrainingCardValidator();
            Assert.All(p.Cards, c => Assert.True(cards.Validate(new SaveTrainingCardCommand(null, null, null, c.Title, c.Steps, null, c.Day, c.NeededOnShift)).IsValid,
                $"{p.Name}: {c.Title}"));
            var tasks = new SaveFavoriteTaskValidator();
            Assert.All(p.Tasks, t => Assert.True(tasks.Validate(new SaveFavoriteTaskCommand(null, t.Title, null, TaskPriority.Medium, t.Category, false, null)).IsValid,
                $"{p.Name}: {t.Title}"));
            Assert.True(p.Tasks.Count <= FavoriteTaskHandlers.Max);

            Assert.True(TimeOnly.TryParseExact(p.Opens, "HH:mm", out _) && TimeOnly.TryParseExact(p.Closes, "HH:mm", out _), p.Name);
            Assert.Contains(p.Lists, l => l.Type == ChecklistType.Opening);
            Assert.Contains(p.Lists, l => l.Type == ChecklistType.Closing);
        }
        Assert.All(Enum.GetValues<BusinessType>(), t => Assert.NotNull(SectorCatalog.For(t)));
    }

    // Pilotta dosya yüklenmez; müşteri, hasta ve misafir bilgisi Shiftle'a yazılmaz (KVKK metni, işletmenin yükümlülüğü).
    [Fact]
    public void Paketler_Dosya_Ve_Kisi_Bilgisi_Istemez()
    {
        foreach (var p in SectorCatalog.All)
        {
            var texts = p.Lists.SelectMany(l => l.Items.Select(i => i.Text)).Concat(p.Tasks.Select(t => t.Title))
                .Concat(p.Cards.SelectMany(c => c.Steps)).ToList();
            Assert.All(texts, t => Assert.DoesNotContain("yükle", t.Replace("yükleme", "")));
            Assert.All(texts.Where(t => t.Contains("fotoğraf")), t => Assert.Contains("çekme", t));
            Assert.All(texts, t => Assert.DoesNotContain("155", t));   // bütün acil çağrılar 112'de
            var days = p.Cards.Select(c => c.Day ?? 0).ToList();
            Assert.True(days.SequenceEqual(days.Order()), $"{p.Name}: kartlar gün sırasında değil");
        }
        BusinessType[] withPeople = [BusinessType.Restaurant, BusinessType.Cafe, BusinessType.FastFood, BusinessType.Bakery, BusinessType.Hospitality,
            BusinessType.Beauty, BusinessType.Gym, BusinessType.Clinic, BusinessType.CareHome, BusinessType.Cleaning, BusinessType.Security];
        Assert.All(withPeople, t => Assert.Contains("ad", SectorCatalog.For(t).Note!));
        Assert.All(withPeople, t => Assert.Matches("yazma|yerine oda numarası yaz", SectorCatalog.For(t).Note!));
    }

    // ── Uygulama ──

    [Fact]
    public async Task Hepsi_Secilince_Eklenir_Ikinci_Kez_Eklenmez()
    {
        await SetupAsync();
        var pack = Restaurant;
        var r = await Apply(All(pack));
        Assert.Equal(new ApplySectorPackResult(pack.Positions.Count, pack.Lists.Count, pack.Tasks.Count, pack.Cards.Count), r);
        Assert.Equal(new ApplySectorPackResult(0, 0, 0, 0), await Apply(All(pack)));

        var positions = await _db.Positions.ToListAsync();
        Assert.Equal(pack.Positions.Count, positions.Count);
        Assert.Equal(5, positions.Select(p => p.ColorCode).Distinct().Count());
        var cook = positions.Single(p => p.Name == "Aşçı").Id;

        var kitchen = await _db.Checklists.Include(c => c.Items).SingleAsync(c => c.Name == "Mutfak açılışı");
        Assert.Equal((cook, 127, (Guid?)null, false), (kitchen.PositionId!.Value, kitchen.Days, kitchen.BranchId, kitchen.NotifyMissed));
        Assert.Equal(Enumerable.Range(0, kitchen.Items.Count), kitchen.Items.Select(i => i.SortOrder).Order());
        var degree = await _db.ChecklistItems.FirstAsync(i => i.Text == "Soğuk dolap");
        Assert.Equal((ChecklistItemKind.Number, "°C"), (degree.Kind, degree.Unit));
        Assert.Equal(Enumerable.Range(0, pack.Tasks.Count), (await _db.FavoriteTasks.Select(f => f.SortOrder).ToListAsync()).Order());
        Assert.Equal(pack.Cards.Count, await _db.TrainingCards.CountAsync());
        Assert.Equal(BusinessType.Restaurant, (await _db.Tenants.SingleAsync()).Type);

        var dto = await Get();
        Assert.Equal((int)BusinessType.Restaurant, dto.Type);
        Assert.True(dto.Positions.All(p => p.Exists) && dto.Lists.All(l => l.Exists) && dto.Tasks.All(t => t.Exists) && dto.Cards.All(c => c.Exists));
    }

    [Fact]
    public async Task Var_Olana_Dokunulmaz_Secilmeyen_Pozisyon_Herkese_Duser()
    {
        await SetupAsync();
        _db.Checklists.Add(new Checklist { Name = "MUTFAK AÇILIŞI", Days = 1, Items = [new ChecklistItem { Text = "Bizim madde" }] });
        _db.Positions.Add(new Position { Name = "Barista", ColorCode = "#0F4C81" });
        _db.Positions.Add(new Position { Name = "Komi", ColorCode = "#111111", HourlyRate = 90, IsActive = false });
        await _db.SaveChangesAsync();

        var r = await Apply(new ApplySectorPackCommand((int)BusinessType.Restaurant, ["komi", " Vale ", "VALE"],
            ["Mutfak açılışı", "Salon açılışı"], [], []));
        Assert.Equal(new ApplySectorPackResult(2, 1, 0, 0), r);

        var mine = await _db.Checklists.Include(c => c.Items).SingleAsync(c => c.Name == "MUTFAK AÇILIŞI");
        Assert.Equal((1, "Bizim madde"), (mine.Days, Assert.Single(mine.Items).Text));
        Assert.Null((await _db.Checklists.SingleAsync(c => c.Name == "Salon açılışı")).PositionId);   // Garson seçilmedi
        var komi = await _db.Positions.SingleAsync(p => p.Name == "Komi");
        Assert.Equal((true, "#111111", 90m), (komi.IsActive, komi.ColorCode, komi.HourlyRate!.Value));
        Assert.Equal("#00656e", (await _db.Positions.SingleAsync(p => p.Name == "Vale")).ColorCode);   // paketin renklerinden sonraki
    }

    [Fact]
    public async Task Ekranda_Gorunen_Renk_Kaydedilir()
    {
        await SetupAsync();
        var shown = (await Get((int)BusinessType.Restaurant)).Positions.ToDictionary(p => p.Name, p => p.ColorCode);
        await Apply(new ApplySectorPackCommand((int)BusinessType.Restaurant, ["Kasiyer", "Bulaşık"], [], [], []));
        Assert.All(await _db.Positions.ToListAsync(), p => Assert.Equal(shown[p.Name], p.ColorCode));
    }

    [Fact]
    public async Task Tanimsiz_Ad_Ya_Da_Dolu_Favori_Hicbir_Sey_Eklemez()
    {
        await SetupAsync();
        var all = All(Restaurant);
        await Assert.ThrowsAsync<InvalidOperationException>(() => Apply(all with { Lists = [.. all.Lists, "Olmayan liste"] }));
        await _db.SaveChangesAsync();
        Assert.Equal((0, 0), (await _db.Positions.CountAsync(), await _db.Checklists.CountAsync()));

        for (var i = 0; i < FavoriteTaskHandlers.Max; i++) _db.FavoriteTasks.Add(new FavoriteTask { Title = $"Görev {i}", SortOrder = i });
        await _db.SaveChangesAsync();
        await Assert.ThrowsAsync<InvalidOperationException>(() => Apply(all));
        Assert.Equal(0, await Open(_tp.CurrentTenantId!.Value).Checklists.CountAsync());
    }

    [Fact]
    public async Task Baska_Isletmenin_Kaydi_Var_Sayilmaz()
    {
        await SetupAsync();
        var other = Open(Guid.NewGuid());
        other.AddRange(new Position { Name = "Barista" }, new Checklist { Name = "Bar açılışı" },
            new FavoriteTask { Title = "Buz makinesini temizle" }, new TrainingCard { Title = "Espresso ve süt", Steps = "x" });
        await other.SaveChangesAsync();

        var dto = await Get();
        Assert.Equal((int)BusinessType.Cafe, dto.Type);
        Assert.False(dto.Positions.Any(p => p.Exists) || dto.Lists.Any(l => l.Exists) || dto.Tasks.Any(t => t.Exists) || dto.Cards.Any(c => c.Exists));
        Assert.Equal((int)BusinessType.Restaurant, (await Get((int)BusinessType.FoodService)).Type);
    }

    [Fact]
    public void Girdi_Sinirlari()
    {
        var v = new ApplySectorPackValidator();
        ApplySectorPackCommand C(params string[] positions) => new((int)BusinessType.Cafe, positions, [], [], []);
        Assert.True(v.Validate(C("Barista", new string('a', 100))).IsValid);
        Assert.All([C(" "), C(new string('a', 101)), C(Enumerable.Range(0, 31).Select(i => $"P{i}").ToArray()),
            C() with { Type = 99 }, C() with { Positions = null! }, C() with { Lists = null! }], c => Assert.False(v.Validate(c).IsValid));
        Assert.False(new SectorPackValidator().Validate(new SectorPackQuery(99)).IsValid);
        Assert.True(new SectorPackValidator().Validate(new SectorPackQuery(null)).IsValid);
    }

    // ── Yetki ──

    [Fact]
    public async Task Yalniz_Sahip_Uygular_Hazirlayan_Gorur()
    {
        await SetupAsync();
        Task Check(RoleType who, object request)
        {
            _cu.CurrentUserId = _people[who];
            return new AccessPolicy(_db, _cu).CheckAsync(request, default);
        }
        var apply = All(Restaurant);
        foreach (var pilot in new[] { false, true })
        {
            using var _ = PilotMode.Force(pilot);
            await Check(RoleType.Owner, apply);
            await Check(RoleType.Owner, new SectorPackQuery(null));
            await Check(RoleType.Manager, new SectorPackQuery(null));
            await Assert.ThrowsAsync<ForbiddenAccessException>(() => Check(RoleType.Manager, apply));
            await Assert.ThrowsAsync<ForbiddenAccessException>(() => Check(RoleType.Staff, apply));
            await Assert.ThrowsAsync<ForbiddenAccessException>(() => Check(RoleType.Staff, new SectorPackQuery(null)));
        }
    }
}
