using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Exceptions;
using Shift.Application.Common.Services;
using Shift.Application.Features.ShiftCover;
using Shift.Application.Features.Shifts.Update;
using Shift.Domain.Entities;
using Shift.Infrastructure.Persistence;
using ShiftEntity = Shift.Domain.Entities.Shift;

namespace Shift.Tests;

// Yerine bul: uygunluk sırası, sorma, ilk kabul eden alır, geçersizleşen teklif.
public class ShiftCoverTests
{
    private readonly Guid _t = Guid.NewGuid();
    private readonly FakeCurrentUserProvider _cu = new();
    private readonly Dictionary<string, Guid> _id = [];
    private ShiftDbContext _db = null!;
    private Guid _branch, _other, _barista, _kasiyer;
    private ShiftEntity _shift = null!;   // Ayşe, Çarşamba 09–17

    private static readonly DateTime Mon = NextMonday();
    private static DateTime NextMonday()
    {
        var d = BusinessTime.Now().Date.AddDays(7);
        while (d.DayOfWeek != DayOfWeek.Monday) d = d.AddDays(1);
        return DateTime.SpecifyKind(d, DateTimeKind.Utc);
    }

    private ShiftCoverHandlers H(string who)
    {
        _cu.CurrentUserId = _id[who];
        return new ShiftCoverHandlers(_db, _cu, new ShiftRuleChecker(_db));
    }

    private async Task SetupAsync()
    {
        _db = new ShiftDbContext(
            new DbContextOptionsBuilder<ShiftDbContext>().UseInMemoryDatabase(Guid.NewGuid().ToString()).Options,
            new FakeTenantProvider { CurrentTenantId = _t });
        var (a, b) = (new Branch { TenantId = _t, Name = "Kadıköy" }, new Branch { TenantId = _t, Name = "Moda" });
        var (bar, kas) = (new Position { TenantId = _t, Name = "Barista" }, new Position { TenantId = _t, Name = "Kasiyer" });
        var (owner, manager) = (new Role { Type = RoleType.Owner, Name = "o" }, new Role { Type = RoleType.Manager, Name = "m" });
        _db.AddRange(a, b, bar, kas, owner, manager);
        (_branch, _other, _barista, _kasiyer) = (a.Id, b.Id, bar.Id, kas.Id);
        void User(string n, Guid? pos, Guid branch, bool active = true, string hash = "x", Guid? role = null)
        {
            var u = new User { TenantId = _t, FullName = n, Email = n + "@x.com", PasswordHash = hash, PositionId = pos, IsActive = active };
            _id[n] = u.Id;
            _db.Add(u);
            _db.UserBranches.Add(new UserBranch { TenantId = _t, UserId = u.Id, BranchId = branch });
            if (role is { } r) _db.UserRoles.Add(new UserRole { TenantId = _t, UserId = u.Id, RoleId = r });
        }
        User("Ayşe", _barista, _branch); User("Can", _barista, _branch); User("Ege", _barista, _branch);
        User("Kasım", _kasiyer, _branch); User("Davetli", _barista, _branch, false, ""); User("Ayrılan", _barista, _branch, false);
        User("Uzak", _barista, _other); User("Müdür", null, _branch, role: manager.Id); User("Sahip", null, _branch, role: owner.Id);
        await _db.SaveChangesAsync();
        _shift = await Add("Ayşe", 2, 9, 8);
    }

    private async Task<ShiftEntity> Add(string? who, int day, int hour, int hours, ShiftStatus status = ShiftStatus.Published)
        => await AddAt(who, Mon.AddDays(day).AddHours(hour), hours, status);

    private async Task<ShiftEntity> AddAt(string? who, DateTime start, double hours, ShiftStatus status = ShiftStatus.Published)
    {
        var s = new ShiftEntity
        {
            TenantId = _t, UserId = who is null ? null : _id[who], BranchId = _branch, PositionId = _barista,
            StartTime = start, EndTime = start.AddHours(hours), Status = status
        };
        _db.Shifts.Add(s);
        await _db.SaveChangesAsync();
        return s;
    }

    private Task<CoverDto> Get(Guid? shift = null) => H("Müdür").Handle(new ShiftCoverQuery(shift ?? _shift.Id), default);
    private Task<int> Ask(params string[] who) => AskFor(_shift, who);
    private Task<int> AskFor(ShiftEntity s, params string[] who)
        => H("Müdür").Handle(new AskCoverCommand(s.Id, who.Select(w => _id[w]).ToList(), null), default);
    private async Task Respond(string who, bool accept, int arrive = 0)
    {
        var offer = await _db.CoverOffers.Where(o => o.UserId == _id[who]).OrderByDescending(o => o.CreatedAt).FirstAsync();
        await H(who).Handle(new RespondCoverCommand(offer.Id, accept, arrive), default);
    }
    private Task<IReadOnlyList<MyCoverOfferDto>> Mine(string who) => H(who).Handle(new MyCoverOffersQuery(), default);
    private Task<int> Told(string who, NotificationType type) => _db.Notifications.CountAsync(n => n.UserId == _id[who] && n.Type == type);
    private static CoverCandidateDto Of(CoverDto d, string name) => d.Candidates.Single(c => c.FullName == name);

    [Fact]
    public async Task Liste_Uygunluga_Ve_Az_Saate_Gore_Siralanir_Nedenini_Yazar()
    {
        await SetupAsync();
        await Add("Can", 0, 9, 8);
        var d = await Get();
        Assert.Equal("Ayşe", d.CurrentUserName);
        Assert.Null(d.AskBlocked);
        // Kendisi, ayrılan, sahip ve başka şubedeki listede yok; az saatli Ege, Can'dan önce.
        Assert.Equal(["Ege", "Can", "Davetli", "Kasım", "Müdür"], d.Candidates.Select(c => c.FullName));
        Assert.Equal([0, 0, 1, 1, 1], d.Candidates.Select(c => c.Group));
        Assert.Equal((0m, Of(d, "Ege").WeekHoursAfter), (Of(d, "Ege").WeekHours, Of(d, "Can").WeekHours));
        Assert.Equal(["Pozisyonu Kasiyer"], Of(d, "Kasım").Notes);
        Assert.True(Of(d, "Kasım").CanAsk);
        Assert.False(Of(d, "Davetli").CanAsk);   // uygulamaya giremez
        Assert.False(Of(d, "Müdür").CanAsk);     // kendine soramaz, atayabilir
    }

    [Fact]
    public async Task Izinli_Ve_Dolu_Kisi_Gelemez_Musait_Olmayan_Ve_Sinir_Asan_Yine_Sorulabilir()
    {
        await SetupAsync();
        var day = DateOnly.FromDateTime(_shift.StartTime);
        _db.TimeOffRequests.AddRange(
            new TimeOffRequest { TenantId = _t, UserId = _id["Can"], StartDate = day, EndDate = day, Status = TimeOffStatus.Approved },
            new TimeOffRequest { TenantId = _t, UserId = _id["Ege"], StartDate = day, EndDate = day, Status = TimeOffStatus.Pending });
        _db.Availabilities.Add(new Availability
        {
            TenantId = _t, UserId = _id["Ege"], DayOfWeek = DayOfWeek.Wednesday, StartTime = new(13, 0), EndTime = new(18, 0),
            Reason = "Okul", Status = AvailabilityStatus.Approved
        });
        await Add("Ege", 1, 16, 8);      // gece 00:00'da biter: arası 9 saat
        await Add("Kasım", 2, 12, 4);    // o saatte dolu
        var d = await Get();
        Assert.Equal((2, false, "İzinli"), (Of(d, "Can").Group, Of(d, "Can").CanAsk, Of(d, "Can").Notes[0]));
        Assert.Equal((2, "O saatte vardiyası var"), (Of(d, "Kasım").Group, Of(d, "Kasım").Notes[0]));
        Assert.Equal((1, true), (Of(d, "Ege").Group, Of(d, "Ege").CanAsk));
        Assert.Equal(["O gün için izin istedi", "Müsait değil: 13:00–18:00 (Okul)", "Diğer vardiyasıyla arası 11 saatten az"], Of(d, "Ege").Notes);
        var e = await Assert.ThrowsAsync<InvalidOperationException>(() => Ask("Can"));
        Assert.Equal("Can kişisine sorulamaz: izinli.", e.Message);
        Assert.Equal(1, await Ask("Ege"));
    }

    [Fact]
    public async Task Ilk_Kabul_Eden_Alir_Digerinin_Teklifi_Kapanir_Herkes_Haberdar_Olur()
    {
        await SetupAsync();
        Assert.Equal(2, await Ask("Can", "Ege"));
        Assert.Equal(1, await Told("Can", NotificationType.CoverRequested));
        Assert.Equal(_id["Ayşe"], (await _db.Shifts.FindAsync(_shift.Id))!.UserId);   // kabule kadar değişmez
        Assert.Single(await Mine("Ege"));
        Assert.Empty(await Mine("Kasım"));

        await Respond("Can", true);
        var s = (await _db.Shifts.FindAsync(_shift.Id))!;
        Assert.Equal((_id["Can"], ShiftStatus.Published, Mon.AddDays(2).AddHours(9)), (s.UserId, s.Status, s.StartTime));
        Assert.Empty(await Mine("Ege"));
        var e = await Assert.ThrowsAsync<InvalidOperationException>(() => Respond("Ege", true));
        Assert.Contains("artık açık değil", e.Message);
        await Respond("Ege", false);   // geç kalan "gelemem" hata vermez
        Assert.Equal(1, await Told("Ayşe", NotificationType.ShiftCancelled));
        Assert.Equal(1, await Told("Müdür", NotificationType.CoverAnswered));
        Assert.Equal(0, await Told("Sahip", NotificationType.CoverAnswered)); // müdür var: sahibe gitmez
        await Assert.ThrowsAsync<InvalidOperationException>(() => Respond("Can", true));   // ikinci basış
    }

    [Fact]
    public async Task Herkes_Gelemezse_Sorana_Bir_Kez_Haber_Gider_Sonradan_Baskasi_Eklenebilir()
    {
        await SetupAsync();
        await Ask("Can", "Ege");
        await Respond("Can", false);
        Assert.Equal(0, await Told("Müdür", NotificationType.CoverAnswered));
        await Respond("Ege", false);
        Assert.Equal(1, await Told("Müdür", NotificationType.CoverAnswered));
        Assert.Equal(2, Of(await Get(), "Can").Answer);
        await Assert.ThrowsAsync<InvalidOperationException>(() => Ask("Can"));   // aynı kişiye ikinci bildirim yok
        Assert.Equal(1, await Ask("Can", "Kasım"));
        Assert.Equal(1, await _db.CoverRequests.CountAsync());
        Assert.Equal(new OpenCoverDto(_shift.Id, _shift.StartTime, 3, 1), (await H("Müdür").Handle(new OpenCoversQuery(_branch), default)).Single());
        await Respond("Kasım", true);   // başka pozisyondan da kabul edilir
        Assert.Equal(_id["Kasım"], (await _db.Shifts.FindAsync(_shift.Id))!.UserId);
    }

    [Fact]
    public async Task Sormaktan_Vazgecilince_Ya_Da_Vardiya_Degisince_Teklif_Gecersizdir()
    {
        await SetupAsync();
        async Task Edit(string who, int startHour) => await new UpdateShiftHandler(_db, new ShiftRuleChecker(_db)).Handle(new UpdateShiftCommand(
            _shift.Id, _barista, _id[who], Mon.AddDays(2).AddHours(startHour), Mon.AddDays(2).AddHours(17), null), default);

        await Ask("Can");
        await H("Müdür").Handle(new CancelCoverCommand(_shift.Id), default);
        Assert.Empty(await Mine("Can"));
        await Assert.ThrowsAsync<InvalidOperationException>(() => Respond("Can", true));

        await Ask("Can");
        await Edit("Ayşe", 11);           // saat değişti
        Assert.Empty(await Mine("Can"));
        await Edit("Ayşe", 9);            // eski saate dönse de eski teklif dirilmez
        Assert.Empty(await Mine("Can"));

        await Ask("Can", "Ege");
        await Edit("Ege", 9);             // telefonda anlaşıp doğrudan atadı
        await Edit("Ayşe", 9);
        Assert.Empty(await Mine("Can"));
        Assert.False((await Get()).IsOpen);
    }

    [Fact]
    public async Task Baskasinin_Teklifine_Yanit_Verilemez()
    {
        await SetupAsync();
        await Ask("Can");
        var offer = await _db.CoverOffers.SingleAsync();
        await Assert.ThrowsAsync<ForbiddenAccessException>(() => H("Ege").Handle(new RespondCoverCommand(offer.Id, true), default));
        await Assert.ThrowsAsync<InvalidOperationException>(() => Ask("Uzak"));
        await Assert.ThrowsAsync<InvalidOperationException>(() => Ask("Müdür"));
    }

    [Fact]
    public async Task Bu_Arada_Baska_Vardiya_Yazilan_Kisi_Kabul_Edemez()
    {
        await SetupAsync();
        await Ask("Can");
        await Add("Can", 2, 12, 4, ShiftStatus.Draft);
        await Assert.ThrowsAsync<InvalidOperationException>(() => Respond("Can", true));
        Assert.Equal(_id["Ayşe"], (await _db.Shifts.FindAsync(_shift.Id))!.UserId);
        Assert.Equal(CoverStatus.Open, (await _db.CoverRequests.SingleAsync()).Status);
    }

    [Theory]
    [InlineData(LaborCheckMode.Inform, false, true)]          // varsayılan: hiçbir şey durmaz
    [InlineData(LaborCheckMode.RequireReason, false, false)]  // sıkı: sorulurken görülmeyen aşım verilmez
    [InlineData(LaborCheckMode.RequireReason, true, true)]    // sıkı: yönetici görüp sorduysa olur
    public async Task Kanun_Siniri_Yalniz_Siki_Denetimde_Ve_Sonradan_Dogduysa_Durdurur(LaborCheckMode mode, bool known, bool ok)
    {
        await SetupAsync();
        _db.OvertimeSettings.Add(new OvertimeSettings { TenantId = _t, LaborCheckMode = mode });
        await _db.SaveChangesAsync();
        if (known) await Add("Can", 1, 16, 8);
        await Ask("Can");
        if (!known) await Add("Can", 1, 16, 8);
        if (ok) await Respond("Can", true);
        else await Assert.ThrowsAsync<InvalidOperationException>(() => Respond("Can", true));
        Assert.Equal(_id[ok ? "Can" : "Ayşe"], (await _db.Shifts.FindAsync(_shift.Id))!.UserId);
    }

    [Fact]
    public async Task Baslamis_Vardiyada_Gelis_Suresi_Baslangici_Kaydirir()
    {
        await SetupAsync();
        var now = BusinessTime.Now();
        var s = await AddAt("Ayşe", now.AddMinutes(-20), 5);
        await AskFor(s, "Can");
        await Assert.ThrowsAsync<InvalidOperationException>(() => RespondLatest(s, 300));   // vardiya bitmiş olur
        await RespondLatest(s, 60);
        var saved = (await _db.Shifts.FindAsync(s.Id))!;
        Assert.Equal(_id["Can"], saved.UserId);
        Assert.InRange((saved.StartTime - now).TotalMinutes, 60, 66);
        Assert.Equal(0, saved.StartTime.Minute % 5);
        Assert.Contains($", başlangıç {saved.StartTime:HH:mm}", (await _db.Notifications.FirstAsync(n => n.UserId == _id["Müdür"] && n.Type == NotificationType.CoverAnswered)).Message);

        async Task RespondLatest(ShiftEntity shift, int arrive)
        {
            var offer = await _db.CoverOffers.SingleAsync(o => o.Request.ShiftId == shift.Id);
            await H("Can").Handle(new RespondCoverCommand(offer.Id, true, arrive), default);
        }
    }

    [Fact]
    public async Task Taslak_Bitmis_Ve_Sahibi_Gelmis_Vardiya_Sorulmaz()
    {
        await SetupAsync();
        var draft = await Add(null, 3, 9, 8, ShiftStatus.Draft);
        var d = await Get(draft.Id);
        Assert.True(d is { AskBlocked: not null, CanAssign: true, CurrentUserName: null });
        await Assert.ThrowsAsync<InvalidOperationException>(() => AskFor(draft, "Can"));

        var past = await AddAt("Ayşe", BusinessTime.Now().AddHours(-10), 8);
        Assert.True(await Get(past.Id) is { AskBlocked: "Bu vardiya bitti.", CanAssign: false });

        await Ask("Can");
        _db.TimeClocks.Add(new TimeClock { TenantId = _t, UserId = _id["Ayşe"], BranchId = _branch, ShiftId = _shift.Id, CheckInTime = _shift.StartTime });
        await _db.SaveChangesAsync();
        Assert.True(await Get() is { AskBlocked: not null, CanAssign: false });
        Assert.Empty(await Mine("Can"));                                                      // Ayşe geldi, soru düştü
        await Assert.ThrowsAsync<InvalidOperationException>(() => Respond("Can", true));
    }

    [Fact]
    public async Task Acik_Vardiyaya_Kisi_Bulunur_Bekleyen_Havuz_Talepleri_Kapanir()
    {
        await SetupAsync();
        var open = await Add(null, 4, 9, 8);
        _db.ShiftSwaps.Add(new ShiftSwap { TenantId = _t, ShiftId = open.Id, RequestedByUserId = _id["Ege"], Type = SwapType.Take });
        _shift.Status = ShiftStatus.UpForGrabs;
        _db.ShiftSwaps.Add(new ShiftSwap { TenantId = _t, ShiftId = _shift.Id, RequestedByUserId = _id["Ayşe"], Type = SwapType.Give, Status = SwapStatus.Approved });
        await _db.SaveChangesAsync();

        await AskFor(open, "Can");
        await Respond("Can", true);
        Assert.Equal(_id["Can"], (await _db.Shifts.FindAsync(open.Id))!.UserId);
        Assert.Equal(SwapStatus.Rejected, (await _db.ShiftSwaps.SingleAsync(x => x.ShiftId == open.Id)).Status);
        Assert.Equal(1, await Told("Ege", NotificationType.ShiftPoolRejected));

        // Havuzdaki vardiyayı yönetici doğrudan atarsa havuzdan çıkar; yoksa başkası yeni sahibinden alabilirdi.
        await new UpdateShiftHandler(_db, new ShiftRuleChecker(_db)).Handle(new UpdateShiftCommand(
            _shift.Id, _barista, _id["Ege"], _shift.StartTime, _shift.EndTime, null), default);
        Assert.Equal(ShiftStatus.Published, (await _db.Shifts.FindAsync(_shift.Id))!.Status);
    }

    [Fact]
    public void Bildirim_Turlerinin_Hepsinin_Telefon_Basligi_Var()
        => Assert.All(Enum.GetValues<NotificationType>(), t => Assert.NotEqual("Yeni bildirim", NotificationText.For(t).Title));

    [Fact]
    public void Dogrulama_Bos_Secim_Uzun_Not_Ve_Uzun_Gelis_Suresini_Reddeder()
    {
        Assert.False(new AskCoverValidator().Validate(new AskCoverCommand(Guid.NewGuid(), [], null)).IsValid);
        Assert.False(new AskCoverValidator().Validate(new AskCoverCommand(Guid.NewGuid(), [Guid.NewGuid()], new string('x', 201))).IsValid);
        Assert.False(new RespondCoverValidator().Validate(new RespondCoverCommand(Guid.NewGuid(), true, 241)).IsValid);
    }
}
