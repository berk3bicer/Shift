using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Authorization;
using Shift.Application.Common.Exceptions;
using Shift.Application.Common.Services;
using Shift.Application.Features.Attachments.Confirm;
using Shift.Application.Features.ShiftCover;
using Shift.Application.Features.Training;
using Shift.Domain.Entities;
using Shift.Infrastructure.Persistence;
using ShiftEntity = Shift.Domain.Entities.Shift;

namespace Shift.Tests;

// Eğitim kartları ve beceri tablosu: kim yazar, kim onaylar, çizelgede hangi saat bilensiz kalır.
public class TrainingTests
{
    private readonly Guid _t = Guid.NewGuid();
    private readonly DateTime _now = BusinessTime.Now();
    private ShiftDbContext _db = null!;
    private Guid _branch, _other, _ayse, _can, _deniz, _guest, _lead, _manager, _owner, _bar, _kasa;

    private async Task SetupAsync()
    {
        _db = new ShiftDbContext(
            new DbContextOptionsBuilder<ShiftDbContext>().UseInMemoryDatabase(Guid.NewGuid().ToString()).Options,
            new FakeTenantProvider { CurrentTenantId = _t });
        var (a, b) = (new Branch { TenantId = _t, Name = "Kadıköy" }, new Branch { TenantId = _t, Name = "Moda" });
        var (bar, kasa) = (new Position { TenantId = _t, Name = "Bar" }, new Position { TenantId = _t, Name = "Kasa" });
        var roles = Enum.GetValues<RoleType>().ToDictionary(r => r, r => new Role { Type = r, Name = r.ToString() });
        _db.AddRange(a, b, bar, kasa, new Tenant { Id = _t, Name = "K", PaidUntil = DateTime.UtcNow.AddYears(1) });
        _db.AddRange(roles.Values);
        Guid Person(string n, RoleType r, Guid? branch, Guid? position = null)
        {
            var u = new User { TenantId = _t, FullName = n, Email = n + "@x.com", PasswordHash = "x", IsActive = true, PositionId = position };
            _db.AddRange(u, new UserRole { TenantId = _t, UserId = u.Id, RoleId = roles[r].Id });
            if (branch is { } id) _db.Add(new UserBranch { TenantId = _t, UserId = u.Id, BranchId = id });
            return u.Id;
        }
        (_branch, _other, _bar, _kasa) = (a.Id, b.Id, bar.Id, kasa.Id);
        _ayse = Person("Ayşe", RoleType.Staff, a.Id, bar.Id);
        _can = Person("Can", RoleType.Staff, a.Id, bar.Id);
        _deniz = Person("Deniz", RoleType.Staff, a.Id, kasa.Id);
        _guest = Person("Gizem", RoleType.Staff, b.Id, bar.Id);
        _lead = Person("Kıdemli", RoleType.AssistantManager, a.Id, bar.Id);
        _manager = Person("Müdür", RoleType.Manager, a.Id);
        _owner = Person("Sahip", RoleType.Owner, null);
        await _db.SaveChangesAsync();
    }

    private FakeCurrentUserProvider As(Guid u) => new() { CurrentUserId = u };
    private readonly FakeFileStorage _files = new();
    private TrainingHandlers H(Guid u) => new(_db, As(u), new FakeFileStorage());
    private Task Allow(Guid u, object request) => new AccessPolicy(_db, As(u)).CheckAsync(request, default);
    private Task<ForbiddenAccessException> Denied(Guid u, object request) => Assert.ThrowsAsync<ForbiddenAccessException>(() => Allow(u, request));
    private Task<Guid> Card(string title = "Espresso", Guid? position = null, bool needed = false, Guid? branch = null, int? day = null, Guid? id = null)
        => new TrainingCardHandlers(_db, _files).Handle(new SaveTrainingCardCommand(id, branch, position, title, ["Isıt", " ", " Çek\nbak "], null, day, needed), default);
    private async Task Approve(Guid by, Guid card, Guid user, bool approved = true)
    {
        await Allow(by, new ApproveTrainingCommand(card, user, approved));
        await H(by).Handle(new ApproveTrainingCommand(card, user, approved), default);
    }
    private Task Ready(Guid user, Guid card, bool ready = true) => H(user).Handle(new MarkTrainingReadyCommand(card, ready), default);
    private Task<MyTrainingDto> Mine(Guid u) => H(u).Handle(new MyTrainingQuery(), default);
    private Guid Plan(Guid? who, double from, double to, Guid? position = null)
    {
        var day = new DateTime(2027, 1, 4, 0, 0, 0, DateTimeKind.Utc);
        var s = new ShiftEntity { TenantId = _t, BranchId = _branch, UserId = who, PositionId = position ?? _bar, StartTime = day.AddHours(from), EndTime = day.AddHours(to), Status = ShiftStatus.Published };
        _db.Add(s);
        _db.SaveChanges();
        return s.Id;
    }
    private Task<IReadOnlyList<SkillGapDto>> Gaps()
        => new SkillGapsHandler(_db).Handle(new SkillGapsQuery(_branch, new(2027, 1, 4, 0, 0, 0, DateTimeKind.Utc), new(2027, 1, 11, 0, 0, 0, DateTimeKind.Utc)), default);

    [Fact]
    public async Task Kart_Bos_Adimlari_Atar_Sirayi_Gune_Gore_Verir()
    {
        await SetupAsync();
        await Card("Zor iş");
        await Card("Vitrin", day: 3);
        var first = await Card("Kasa", day: 1);
        var board = await H(_manager).Handle(new TrainingBoardQuery(_branch), default);
        Assert.Equal(["Kasa", "Vitrin", "Zor iş"], board.Cards.Select(c => c.Title));
        Assert.Equal(["Isıt", "Çek bak"], board.Cards[0].Steps);

        await Card("Kasa açılışı", id: first);
        await new TrainingCardHandlers(_db, _files).Handle(new DeleteTrainingCardCommand(first), default);
        Assert.Equal(2, (await H(_manager).Handle(new TrainingBoardQuery(_branch), default)).Cards.Count);
        await Assert.ThrowsAsync<InvalidOperationException>(() => Card(id: first));
        await Assert.ThrowsAsync<InvalidOperationException>(() => Ready(_ayse, first));
    }

    [Theory]
    [InlineData("http://x.com/a", false)]
    [InlineData("javascript:alert(1)", false)]
    [InlineData("https://youtu.be/abc", true)]
    [InlineData("", true)]
    public void Video_Yalniz_Guvenli_Baglanti(string url, bool ok)
        => Assert.Equal(ok, new SaveTrainingCardValidator().Validate(new SaveTrainingCardCommand(null, null, null, "Kart", ["a"], url, null, false)).IsValid);

    [Fact]
    public void Bos_Kart_Ve_Gecersiz_Gun_Kabul_Edilmez()
    {
        var v = new SaveTrainingCardValidator();
        Assert.False(v.Validate(new SaveTrainingCardCommand(null, null, null, " ", ["a"], null, null, false)).IsValid);
        Assert.False(v.Validate(new SaveTrainingCardCommand(null, null, null, "Kart", [" "], null, null, false)).IsValid);
        Assert.False(v.Validate(new SaveTrainingCardCommand(null, null, null, "Kart", null!, null, null, false)).IsValid);
        Assert.False(v.Validate(new SaveTrainingCardCommand(null, null, null, "Kart", ["a"], null, 15, false)).IsValid);
    }

    [Fact]
    public async Task Personel_Kendi_Pozisyonunun_Kartlarini_Gorur_Bildigi_Is_Kaybolmaz()
    {
        await SetupAsync();
        await Card("Herkes");
        var bar = await Card("Bar", _bar);
        await Card("Kasa", _kasa);
        await Card("Moda", branch: _other);
        Assert.Equal(["Bar", "Herkes"], (await Mine(_ayse)).Cards.Select(c => c.Card.Title));
        await Approve(_manager, bar, _ayse);
        (await _db.Users.FindAsync(_ayse))!.PositionId = _kasa;
        await _db.SaveChangesAsync();
        Assert.Equal(["Bar", "Herkes", "Kasa"], (await Mine(_ayse)).Cards.Select(c => c.Card.Title));
    }

    [Fact]
    public async Task Hazirim_Yakindaki_Yoneticilere_Bir_Kez_Gider_Onay_Kisiye_Doner()
    {
        await SetupAsync();
        var card = await Card();
        await Ready(_ayse, card);
        await Ready(_ayse, card);
        var sent = await _db.Notifications.Where(n => n.Type == NotificationType.TrainingReady).Select(n => n.UserId).ToListAsync();
        Assert.Equal(new[] { _lead, _manager }.Order(), sent.Order());

        await Approve(_lead, card, _ayse);
        Assert.Equal(_ayse, (await _db.Notifications.SingleAsync(n => n.Type == NotificationType.TrainingApproved)).UserId);
        var mine = (await Mine(_ayse)).Cards.Single();
        Assert.Equal("Kıdemli", mine.ApprovedBy);
        await Ready(_ayse, card, false);   // onaylı kart geri alınamaz
        Assert.NotNull((await Mine(_ayse)).Cards.Single().ReadyAt);
    }

    [Fact]
    public async Task Kidemlinin_Hazirligi_Yalniz_Yoneticiye_Gider()
    {
        await SetupAsync();
        await Ready(_lead, await Card());
        Assert.Equal(_manager, (await _db.Notifications.SingleAsync()).UserId);
    }

    [Fact]
    public async Task Eski_Ekibi_Topluca_Isaretlemek_Bildirim_Yagdirmaz()
    {
        await SetupAsync();
        var card = await Card();
        foreach (var u in new[] { _ayse, _can, _deniz }) await Approve(_manager, card, u);
        Assert.Empty(_db.Notifications);
    }

    [Fact]
    public async Task Isi_Bilen_Arkadas_Hazir_Olani_Onaylar_Gerisini_Yapamaz()
    {
        await SetupAsync();
        var card = await Card();
        await Ready(_can, card);
        await Denied(_ayse, new ApproveTrainingCommand(card, _can, true));   // Ayşe henüz bilmiyor
        await Approve(_manager, card, _ayse);
        Assert.Equal("Can", (await Mine(_ayse)).Waiting.Single().Name);
        await Denied(_ayse, new ApproveTrainingCommand(card, _deniz, true)); // "hazırım" demedi
        await Denied(_ayse, new ApproveTrainingCommand(card, _guest, true)); // başka şube
        await Approve(_ayse, card, _can);
        Assert.Empty((await Mine(_ayse)).Waiting);
        await Denied(_ayse, new ApproveTrainingCommand(card, _can, false));
        await Approve(_manager, card, _can, false);
        Assert.Null((await Mine(_can)).Cards.Single().ReadyAt);
    }

    [Fact]
    public async Task Kimse_Kendini_Onaylayamaz_Yoneticiyi_Sahip_Onaylar()
    {
        await SetupAsync();
        var card = await Card();
        await Denied(_lead, new ApproveTrainingCommand(card, _lead, true));
        await Denied(_lead, new ApproveTrainingCommand(card, _manager, true));
        await Denied(_manager, new ApproveTrainingCommand(card, _manager, true));
        await Approve(_owner, card, _manager);
        await Approve(_owner, card, _owner);   // üstünde kimse yok
    }

    [Fact]
    public async Task Tezgaha_Gecen_Sahip_Tabloda_Yer_Alir()
    {
        await SetupAsync();
        async Task<List<string>> People() => (await H(_owner).Handle(new TrainingBoardQuery(_branch), default)).People.Select(p => p.Name).ToList();
        Assert.DoesNotContain("Sahip", await People());
        Plan(_owner, 8, 12);
        Assert.Contains("Sahip", await People());
        Assert.False((await H(_manager).Handle(new TrainingBoardQuery(_branch), default)).People.Single(p => p.Name == "Sahip").CanMark);
    }

    [Fact]
    public async Task Ortak_Karti_Yonetici_Degistiremez_Fotografa_Personel_Dokunamaz()
    {
        await SetupAsync();
        var shared = await Card();
        var own = await Card("Bizim", branch: _branch);
        SaveTrainingCardCommand Save(Guid? id, Guid? branch) => new(id, branch, null, "Kart", ["a"], null, null, false);
        await Denied(_manager, Save(null, null));
        await Denied(_manager, Save(shared, _branch));   // ortak kartı kendi şubesine çekemez
        await Denied(_manager, Save(null, _other));
        await Denied(_manager, new DeleteTrainingCardCommand(shared));
        await Allow(_manager, Save(own, _branch));
        await Denied(_lead, Save(null, _branch));
        await Allow(_manager, new ConfirmAttachmentCommand(AttachmentOwnerType.TrainingCard, own, "k", null, null));
        await Denied(_ayse, new ConfirmAttachmentCommand(AttachmentOwnerType.TrainingCard, own, "k", null, null));
        await Denied(_manager, new ConfirmAttachmentCommand(AttachmentOwnerType.TrainingCard, shared, "k", null, null));
        await Denied(_guest, new MarkTrainingReadyCommand(own, true));
    }

    [Fact]
    public async Task Karta_En_Cok_Dort_Fotograf()
    {
        await SetupAsync();
        var card = await Card();
        Task Add() => new ConfirmAttachmentHandler(_db, As(_owner)).Handle(
            new ConfirmAttachmentCommand(AttachmentOwnerType.TrainingCard, card, $"trainingcard/{card:N}/{Guid.NewGuid():N}.jpg", "image/jpeg", "x.jpg"), default);
        for (var i = 0; i < 4; i++) await Add();
        await Assert.ThrowsAsync<InvalidOperationException>(Add);
        var photos = (await H(_manager).Handle(new TrainingBoardQuery(_branch), default)).Cards.Single().Photos;
        Assert.Equal(4, photos.Count);
        await new TrainingCardHandlers(_db, _files).Handle(new DeleteTrainingPhotoCommand(photos[0].Id), default);
        Assert.Single(_files.Deleted); // dosyanın kendisi de silinir
        await Add();
    }

    [Fact]
    public async Task Yeni_Gelenin_Gunu_Ilk_Giristen_Sayilir()
    {
        await SetupAsync();
        Assert.Equal(1, (await Mine(_ayse)).DayNo);
        _db.Add(new TimeClock { TenantId = _t, UserId = _ayse, BranchId = _branch, CheckInTime = _now.Date.AddDays(-4).AddHours(9), Method = ClockMethod.QR });
        await _db.SaveChangesAsync();
        Assert.Equal(5, (await Mine(_ayse)).DayNo);
    }

    [Fact]
    public async Task Cizelgede_Bilenin_Olmadigi_Saatler_Cikar()
    {
        await SetupAsync();
        var card = await Card("Espresso", _bar, needed: true);
        await Card("Vitrin");   // işaretlenmemiş kart karışmaz
        Plan(_can, 8, 16);
        Plan(_ayse, 10, 14);
        Plan(_deniz, 16, 20, _kasa);   // bar işi değil
        Assert.Empty((await Gaps()).Single().KnownBy);          // kimse işaretli değilken saat saat uyarmaz
        await Approve(_manager, card, _ayse);
        var gap = (await Gaps()).Single();
        Assert.Equal(["Ayşe"], gap.KnownBy);
        Assert.Equal([(8, 10), (14, 16)], gap.Gaps.Select(g => (g.Start.Hour, g.End.Hour)));
        Assert.Equal(["Can"], gap.Gaps[0].OnShift);
        // Bilen kişi başka pozisyonda da olsa dükkândadır.
        await Approve(_manager, card, _deniz);
        Plan(_deniz, 14, 15.75, _kasa);
        Assert.Equal([(8, 10)], (await Gaps()).Single().Gaps.Select(g => (g.Start.Hour, g.End.Hour)));   // 15 dakikalık boşluk sayılmaz
        await Approve(_manager, card, _can);
        Assert.Empty(await Gaps());
    }

    [Fact]
    public async Task Yerine_Aranan_Kisinin_Bildigi_Is_Adayda_Yazar_Ama_Elemez()
    {
        await SetupAsync();
        var card = await Card("Espresso", _bar, needed: true);
        await Approve(_manager, card, _ayse);
        var shift = Plan(_ayse, 9, 17);
        async Task<CoverCandidateDto> Can() => (await new ShiftCoverHandlers(_db, As(_manager), null!).Handle(new ShiftCoverQuery(shift), default))
            .Candidates.Single(c => c.UserId == _can);
        var can = await Can();
        Assert.Contains("Bu işi henüz onaylanmadı: Espresso", can.Notes);
        Assert.True(can.CanAsk);
        await Approve(_manager, card, _can);
        Assert.Equal(0, (await Can()).Group);
    }
}
