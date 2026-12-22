using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Authorization;
using Shift.Application.Common.Exceptions;
using Shift.Application.Common.Services;
using Shift.Application.Features.Availabilities.Create;
using Shift.Application.Features.Availabilities.Decide;
using Shift.Application.Features.Availabilities.List;
using Shift.Application.Features.Availabilities.Mine;
using Shift.Application.Features.Availabilities.Pending;
using Shift.Application.Features.Availabilities.Request;
using Shift.Application.Features.Availabilities.Withdraw;
using Shift.Domain.Entities;
using Shift.Infrastructure.Persistence;
using ShiftEntity = Shift.Domain.Entities.Shift;

namespace Shift.Tests;

// Personel müsait olmadığı saatleri bildirir; yönetici onaylayana kadar müsaitliğe yazılmaz.
public class AvailabilityRequestTests
{
    private readonly FakeCurrentUserProvider _cu = new();
    private ShiftDbContext _db = null!;
    private Guid _branch, _position, _owner, _manager, _otherManager, _staff, _peer;

    private async Task SetupAsync()
    {
        var tenant = Guid.NewGuid();
        _db = new ShiftDbContext(
            new DbContextOptionsBuilder<ShiftDbContext>().UseInMemoryDatabase(Guid.NewGuid().ToString()).Options,
            new FakeTenantProvider { CurrentTenantId = tenant });
        var a = new Branch { TenantId = tenant, Name = "A" };
        var b = new Branch { TenantId = tenant, Name = "B" };
        var pos = new Position { TenantId = tenant, Name = "Barista" };
        var roles = Enum.GetValues<RoleType>().ToDictionary(t => t, t => new Role { Type = t, Name = t.ToString() });
        _db.AddRange(a, b, pos);
        _db.AddRange(roles.Values);
        Guid User(string name, RoleType role, Branch? branch)
        {
            var u = new User { TenantId = tenant, FullName = name, Email = $"{name}@x.com", PasswordHash = "x", IsActive = true };
            _db.Add(u);
            _db.Add(new UserRole { TenantId = tenant, UserId = u.Id, RoleId = roles[role].Id });
            if (branch is not null) _db.Add(new UserBranch { TenantId = tenant, UserId = u.Id, BranchId = branch.Id });
            return u.Id;
        }
        _owner = User("Sahip", RoleType.Owner, null);
        _manager = User("Yonetici", RoleType.Manager, a);
        _otherManager = User("DigerYonetici", RoleType.Manager, b);
        _staff = User("Zeynep", RoleType.Staff, a);
        _peer = User("Can", RoleType.Staff, a);
        _branch = a.Id;
        _position = pos.Id;
        await _db.SaveChangesAsync();
    }

    private static TimeOnly T(int h) => new(h, 0);

    private Task<RequestAvailabilityResult> Request(Guid who, params DayOfWeek[] days)
    {
        _cu.CurrentUserId = who;
        return new RequestAvailabilityHandler(_db, _cu)
            .Handle(new RequestAvailabilityCommand(days, T(9), T(13), " Okul "), CancellationToken.None);
    }

    private async Task Decide(Guid who, bool approve, params Guid[] ids)
    {
        _cu.CurrentUserId = who;
        var command = new DecideAvailabilitiesCommand(ids, approve);
        await new AccessPolicy(_db, _cu).CheckAsync(command, CancellationToken.None);
        await new DecideAvailabilitiesHandler(_db, _cu).Handle(command, CancellationToken.None);
    }

    private Task Withdraw(Guid who, Guid id)
    {
        _cu.CurrentUserId = who;
        return new WithdrawAvailabilityHandler(_db, _cu).Handle(new WithdrawAvailabilityCommand(id), CancellationToken.None);
    }

    private Task<IReadOnlyList<PendingAvailabilityDto>> Pending(Guid who)
    {
        _cu.CurrentUserId = who;
        return new PendingAvailabilitiesHandler(_db, _cu).Handle(new PendingAvailabilitiesQuery(), CancellationToken.None);
    }

    private Task<IReadOnlyList<AvailabilityDto>> Approved(Guid user)
        => new ListAvailabilitiesHandler(_db).Handle(new ListAvailabilitiesQuery(user), CancellationToken.None);

    // 6 Temmuz 2026 = Pazartesi
    private Task<IReadOnlyList<string>> MondayWarnings()
        => new ShiftRuleChecker(_db).CheckAsync(_staff, new DateTime(2026, 7, 6, 10, 0, 0, DateTimeKind.Utc),
            new DateTime(2026, 7, 6, 15, 0, 0, DateTimeKind.Utc), null, CancellationToken.None);

    [Fact]
    public async Task Talep_Onaylanana_Kadar_Musaitlige_Yazilmaz()
    {
        await SetupAsync();
        var ids = (await Request(_staff, DayOfWeek.Monday, DayOfWeek.Tuesday)).AvailabilityIds;

        Assert.Empty(await Approved(_staff));
        Assert.Empty(await MondayWarnings());
        // Karar verebilecekler haber alır: şube yöneticisi + sahip, başka şubeninki değil.
        var told = await _db.Notifications.Where(n => n.Type == NotificationType.AvailabilitySubmitted).Select(n => n.UserId).ToListAsync();
        Assert.Equal(new[] { _manager, _owner }.Order(), told.Order());
        Assert.Equal(2, (await Pending(_manager)).Count);
        Assert.Empty(await Pending(_otherManager));

        await Decide(_manager, true, [.. ids]);

        Assert.Equal(2, (await Approved(_staff)).Count);
        Assert.Contains(await MondayWarnings(), w => w.Contains("müsait değil") && w.Contains("Okul"));
        var note = await _db.Notifications.SingleAsync(n => n.UserId == _staff);
        Assert.Equal(NotificationType.AvailabilityApproved, note.Type);
        Assert.Contains("Pazartesi 09:00–13:00, Salı 09:00–13:00", note.Message);
        Assert.All(await _db.Availabilities.ToListAsync(), a => Assert.Equal(_manager, a.DecidedByUserId));
    }

    [Fact]
    public async Task Reddedilen_Yazilmaz_Kisi_Gorur_Ve_Kaldirabilir()
    {
        await SetupAsync();
        var id = (await Request(_staff, DayOfWeek.Monday)).AvailabilityIds[0];
        await Decide(_manager, false, id);

        Assert.Empty(await Approved(_staff));
        Assert.Empty(await MondayWarnings());
        Assert.Equal(NotificationType.AvailabilityRejected, (await _db.Notifications.SingleAsync(n => n.UserId == _staff)).Type);
        _cu.CurrentUserId = _staff;
        var mine = await new MyAvailabilitiesHandler(_db, _cu).Handle(new MyAvailabilitiesQuery(), CancellationToken.None);
        Assert.Equal((int)AvailabilityStatus.Rejected, Assert.Single(mine).Status);
        // Sonuçlanan talep yeniden karara alınamaz; aynı saat yeniden istenebilir.
        await Assert.ThrowsAsync<InvalidOperationException>(() => Decide(_manager, true, id));
        await Request(_staff, DayOfWeek.Monday);
        await Withdraw(_staff, id);
        Assert.Equal(1, await _db.Availabilities.CountAsync());
    }

    [Fact]
    public async Task Yetkisiz_Karar_Veremez_Yoneticininkine_Sahip_Karar_Verir()
    {
        await SetupAsync();
        var id = (await Request(_staff, DayOfWeek.Monday)).AvailabilityIds[0];
        await Assert.ThrowsAsync<ForbiddenAccessException>(() => Decide(_staff, true, id));
        await Assert.ThrowsAsync<ForbiddenAccessException>(() => Decide(_peer, true, id));
        await Assert.ThrowsAsync<ForbiddenAccessException>(() => Decide(_otherManager, true, id));

        var own = (await Request(_manager, DayOfWeek.Friday)).AvailabilityIds[0];
        await Assert.ThrowsAsync<ForbiddenAccessException>(() => Decide(_manager, true, own));
        // Yetkisi olmayan bir kayıt araya sıkıştırılırsa hiçbiri geçmez.
        await Assert.ThrowsAsync<ForbiddenAccessException>(() => Decide(_manager, true, id, own));
        Assert.Empty(await Approved(_staff));
        await Decide(_owner, true, own);
        Assert.Single(await Approved(_manager));
    }

    [Fact]
    public async Task Bekleyen_Geri_Cekilir_Onayli_Ve_Baskasininki_Kaldirilamaz()
    {
        await SetupAsync();
        var ids = (await Request(_staff, DayOfWeek.Monday, DayOfWeek.Tuesday)).AvailabilityIds;
        await Assert.ThrowsAsync<ForbiddenAccessException>(() => Withdraw(_peer, ids[0]));
        await Withdraw(_staff, ids[0]);
        // Yönetici eski ekranda geri çekileni onaylamaya kalkarsa hata alır.
        await Assert.ThrowsAsync<InvalidOperationException>(() => Decide(_manager, true, ids[0]));

        await Decide(_manager, true, ids[1]);
        await Assert.ThrowsAsync<InvalidOperationException>(() => Withdraw(_staff, ids[1]));
        Assert.Single(await Approved(_staff));
    }

    [Fact]
    public async Task Ayni_Saat_Ikinci_Kez_Bildirilemez()
    {
        await SetupAsync();
        await Request(_staff, DayOfWeek.Monday);
        var ex = await Assert.ThrowsAsync<InvalidOperationException>(() => Request(_staff, DayOfWeek.Monday, DayOfWeek.Friday));
        Assert.Contains("Pazartesi 09:00–13:00", ex.Message);
        Assert.Equal(1, await _db.Availabilities.CountAsync());
        await Request(_peer, DayOfWeek.Monday); // başkasını etkilemez
    }

    [Fact]
    public async Task Yonetici_O_Saatlerdeki_Planli_Vardiyayi_Gorur()
    {
        await SetupAsync();
        await Request(_staff, DayOfWeek.Monday, DayOfWeek.Tuesday);
        var monday = BusinessTime.Now().Date.AddDays(7);
        while (monday.DayOfWeek != DayOfWeek.Monday) monday = monday.AddDays(1);
        ShiftEntity S(DateTime day, int from, int to) => new()
        {
            BranchId = _branch, PositionId = _position, UserId = _staff, Status = ShiftStatus.Published,
            StartTime = DateTime.SpecifyKind(day.AddHours(from), DateTimeKind.Utc),
            EndTime = DateTime.SpecifyKind(day.AddHours(to), DateTimeKind.Utc)
        };
        _db.AddRange(S(monday, 8, 12), S(monday.AddDays(7), 12, 20), S(monday.AddDays(14), 13, 20), S(monday.AddDays(-700), 8, 12));
        await _db.SaveChangesAsync();

        var items = await Pending(_owner);
        Assert.Equal(2, items.Single(i => i.DayOfWeek == 1).ConflictCount);
        Assert.Equal(0, items.Single(i => i.DayOfWeek == 2).ConflictCount);
    }

    [Fact]
    public async Task Yoneticinin_Girdigi_Dogrudan_Yazilir_Personele_Haber_Gider()
    {
        await SetupAsync();
        _cu.CurrentUserId = _manager;
        await new CreateAvailabilityHandler(_db, _cu)
            .Handle(new CreateAvailabilityCommand(_staff, DayOfWeek.Monday, T(9), T(13), null), CancellationToken.None);
        Assert.Single(await Approved(_staff));
        Assert.Equal(_staff, (await _db.Notifications.SingleAsync()).UserId);
    }

    [Theory]
    [InlineData(0, 9, 13, false)]  // gün seçilmemiş
    [InlineData(1, 13, 9, false)]  // ters saat
    [InlineData(1, 9, 13, true)]
    public void Dogrulama(int dayCount, int from, int to, bool ok)
        => Assert.Equal(ok, new RequestAvailabilityValidator().Validate(new RequestAvailabilityCommand(
            Enumerable.Repeat(DayOfWeek.Monday, dayCount).ToList(), T(from), T(to), null)).IsValid);
}
