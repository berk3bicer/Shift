using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Exceptions;
using Shift.Application.Common.Services;
using Shift.Application.Features.ShiftPool.Decide;
using Shift.Application.Features.ShiftPool.Give;
using Shift.Application.Features.ShiftPool.Mine;
using Shift.Application.Features.ShiftPool.Pending;
using Shift.Application.Features.ShiftPool.Take;
using Shift.Application.Features.ShiftPool.Withdraw;
using Shift.Application.Features.ShiftPool.List;
using Shift.Application.Features.ShiftPool.State;
using Shift.Application.Features.Shifts.List;
using Shift.Domain.Entities;
using Shift.Infrastructure.Persistence;
using ShiftEntity = Shift.Domain.Entities.Shift;

namespace Shift.Tests;

// Vardiya Havuzu (Shift Pool): Give / Take / Approve / Reject.
// Onay modu (Open/ApprovalRequired/Closed) davranışı + İş Kanunu çakışma bloğu +
// rol/sahiplik yetki kontrolleri + ŞART 1 (onay anında re-check).
public class ShiftPoolTests
{
    private readonly Guid _tenantId = Guid.NewGuid();
    private ShiftDbContext _db = null!;
    private Guid _branchA;
    private Guid _baristaPositionId, _kasiyerPositionId;
    private Guid _ownerId, _managerId, _giver, _peer, _wrongPosUser;

    private async Task SetupAsync()
    {
        var tenantProvider = new FakeTenantProvider { CurrentTenantId = _tenantId };
        var options = new DbContextOptionsBuilder<ShiftDbContext>()
            .UseInMemoryDatabase(databaseName: Guid.NewGuid().ToString())
            .Options;
        _db = new ShiftDbContext(options, tenantProvider);

        var branchA = new Branch { TenantId = _tenantId, Name = "Kadıköy" };
        var barista = new Position { TenantId = _tenantId, Name = "Barista" };
        var kasiyer = new Position { TenantId = _tenantId, Name = "Kasiyer" };
        var ownerRole = new Role { Type = RoleType.Owner, Name = "Owner" };
        var managerRole = new Role { Type = RoleType.Manager, Name = "Manager" };
        var staffRole = new Role { Type = RoleType.Staff, Name = "Staff" };
        _db.Branches.Add(branchA);
        _db.Positions.AddRange(barista, kasiyer);
        _db.Roles.AddRange(ownerRole, managerRole, staffRole);
        await _db.SaveChangesAsync();

        _branchA = branchA.Id;
        _baristaPositionId = barista.Id;
        _kasiyerPositionId = kasiyer.Id;

        _ownerId = await AddUserAsync(ownerRole.Id, branchId: null, positionId: null);
        _managerId = await AddUserAsync(managerRole.Id, _branchA, positionId: null);
        _giver = await AddUserAsync(staffRole.Id, _branchA, _baristaPositionId);
        _peer = await AddUserAsync(staffRole.Id, _branchA, _baristaPositionId);
        _wrongPosUser = await AddUserAsync(staffRole.Id, _branchA, _kasiyerPositionId);
    }

    private async Task<Guid> AddUserAsync(Guid roleId, Guid? branchId, Guid? positionId)
    {
        var user = new User
        {
            TenantId = _tenantId,
            FullName = "U-" + Guid.NewGuid().ToString("N")[..6],
            Email = $"{Guid.NewGuid():N}@x.com",
            PasswordHash = "x",
            PositionId = positionId
        };
        _db.Users.Add(user);
        _db.UserRoles.Add(new UserRole { TenantId = _tenantId, UserId = user.Id, RoleId = roleId });
        if (branchId is { } b)
            _db.UserBranches.Add(new UserBranch { TenantId = _tenantId, UserId = user.Id, BranchId = b });
        await _db.SaveChangesAsync();
        return user.Id;
    }

    private static DateTime D(int day, int hour) =>
        new DateTime(2032, 10, day, hour, 0, 0, DateTimeKind.Utc);

    private async Task<Guid> AddShiftAsync(
        Guid? userId, Guid positionId, ShiftStatus status, DateTime start, DateTime end)
    {
        var shift = new ShiftEntity
        {
            BranchId = _branchA,
            PositionId = positionId,
            UserId = userId,
            StartTime = start,
            EndTime = end,
            Status = status
        };
        _db.Shifts.Add(shift);
        await _db.SaveChangesAsync();
        return shift.Id;
    }

    private async Task SetModeAsync(PoolApprovalMode mode)
    {
        _db.ShiftPoolSettings.Add(new ShiftPoolSettings { ApprovalMode = mode });
        await _db.SaveChangesAsync();
    }

    private GiveShiftHandler GiveHandler(Guid callerId)
        => new(_db, new FakeCurrentUserProvider { CurrentUserId = callerId });

    private TakeShiftHandler TakeHandler(Guid callerId)
        => new(_db, new FakeCurrentUserProvider { CurrentUserId = callerId },
            new ShiftRuleChecker(_db, new FakeCurrentUserProvider { CurrentUserId = callerId }));

    private DecideShiftSwapHandler DecideHandler(Guid callerId)
        => new(_db, new FakeCurrentUserProvider { CurrentUserId = callerId },
            new ShiftRuleChecker(_db, new FakeCurrentUserProvider { CurrentUserId = callerId }));

    // ─────────────────────────── GIVE ───────────────────────────

    // ── Açık modda sun: Shift → UpForGrabs, swap Approved, uygun personele bildirim ──
    [Fact]
    public async Task Give_Acik_Mod_UpForGrabs_Ve_Uygun_Personele_Bildirim()
    {
        await SetupAsync();
        await SetModeAsync(PoolApprovalMode.Open);
        var shiftId = await AddShiftAsync(_giver, _baristaPositionId, ShiftStatus.Published, D(5, 9), D(5, 13));

        var result = await GiveHandler(_giver).Handle(new GiveShiftCommand(shiftId, "Sınavım var"), CancellationToken.None);

        Assert.Equal((int)SwapStatus.Approved, result.Status);
        Assert.Equal((int)ShiftStatus.UpForGrabs, result.ShiftStatus);

        var savedShift = await _db.Shifts.FirstAsync(s => s.Id == shiftId);
        Assert.Equal(ShiftStatus.UpForGrabs, savedShift.Status);
        Assert.Equal(_giver, savedShift.UserId);   // sahibi hâlâ giver, biri kapana kadar

        // Uygun peer (aynı pozisyon+şube) bildirim aldı; giver'a gitmedi.
        Assert.Equal("5 Ekim Salı 09:00–13:00. İstersen alabilirsin.",
            (await _db.Notifications.SingleAsync(n => n.UserId == _peer && n.Type == NotificationType.ShiftUpForGrabs)).Message);
        Assert.Equal(0, await _db.Notifications.CountAsync(n => n.UserId == _giver));
        // Farklı pozisyondaki kullanıcı görünürlük dışı → bildirim yok.
        Assert.Equal(0, await _db.Notifications.CountAsync(n => n.UserId == _wrongPosUser));
    }

    // ── Başkasının vardiyasını sunamaz → 403 (ForbiddenAccessException) ──
    [Fact]
    public async Task Give_Baskasinin_Vardiyasi_403()
    {
        await SetupAsync();
        await SetModeAsync(PoolApprovalMode.Open);
        var shiftId = await AddShiftAsync(_giver, _baristaPositionId, ShiftStatus.Published, D(5, 9), D(5, 13));

        // _peer, _giver'ın vardiyasını sunmaya çalışıyor.
        await Assert.ThrowsAsync<ForbiddenAccessException>(() =>
            GiveHandler(_peer).Handle(new GiveShiftCommand(shiftId, "Sınavım var"), CancellationToken.None));

        var savedShift = await _db.Shifts.FirstAsync(s => s.Id == shiftId);
        Assert.Equal(ShiftStatus.Published, savedShift.Status);   // değişmedi
    }

    // ── Kapalı modda sunamaz → 403 ──
    [Fact]
    public async Task Give_Kapali_Mod_403()
    {
        await SetupAsync();
        await SetModeAsync(PoolApprovalMode.Closed);
        var shiftId = await AddShiftAsync(_giver, _baristaPositionId, ShiftStatus.Published, D(5, 9), D(5, 13));

        await Assert.ThrowsAsync<ForbiddenAccessException>(() =>
            GiveHandler(_giver).Handle(new GiveShiftCommand(shiftId, "Sınavım var"), CancellationToken.None));

        Assert.Equal(0, await _db.ShiftSwaps.CountAsync());
    }

    // ── SABİT ÜRÜN KARARI (b): ApprovalRequired'da sun → swap Pending, Shift DEĞİŞMEZ (Published kalır) ──
    [Fact]
    public async Task Give_ApprovalRequired_Pending_Shift_Published_Kalir()
    {
        await SetupAsync();
        await SetModeAsync(PoolApprovalMode.ApprovalRequired);
        var shiftId = await AddShiftAsync(_giver, _baristaPositionId, ShiftStatus.Published, D(5, 9), D(5, 13));

        var result = await GiveHandler(_giver).Handle(new GiveShiftCommand(shiftId, "Sınavım var"), CancellationToken.None);

        Assert.Equal((int)SwapStatus.Pending, result.Status);
        Assert.Equal((int)ShiftStatus.Published, result.ShiftStatus);   // havuza düşmedi

        var savedShift = await _db.Shifts.FirstAsync(s => s.Id == shiftId);
        Assert.Equal(ShiftStatus.Published, savedShift.Status);         // yönetici kontrolü öncelikli

        // Yöneticiye onay bildirimi (giver hariç). Owner + Manager.
        Assert.True(await _db.Notifications.CountAsync(
            n => n.Type == NotificationType.ShiftPoolActionRequested) >= 1);
        Assert.Equal(0, await _db.Notifications.CountAsync(
            n => n.UserId == _giver && n.Type == NotificationType.ShiftPoolActionRequested));
    }

    // ─────────────────────────── TAKE ───────────────────────────

    // ── Açık modda kap (UpForGrabs vardiya): UserId taker'a geçer, Filled ──
    [Fact]
    public async Task Take_Acik_Mod_UserId_Degisir_Filled()
    {
        await SetupAsync();
        await SetModeAsync(PoolApprovalMode.Open);
        var shiftId = await AddShiftAsync(_giver, _baristaPositionId, ShiftStatus.UpForGrabs, D(6, 9), D(6, 13));

        var result = await TakeHandler(_peer).Handle(new TakeShiftCommand(shiftId), CancellationToken.None);

        Assert.Equal((int)SwapStatus.Approved, result.Status);
        Assert.Equal((int)ShiftStatus.Filled, result.ShiftStatus);

        var savedShift = await _db.Shifts.FirstAsync(s => s.Id == shiftId);
        Assert.Equal(_peer, savedShift.UserId);          // sahiplik değişti
        Assert.Equal(ShiftStatus.Filled, savedShift.Status);

        // Yöneticiye bilgi bildirimi.
        Assert.True(await _db.Notifications.CountAsync(
            n => n.Type == NotificationType.ShiftTaken) >= 1);
    }

    // ── Açık vardiya (UserId=null, Published, hiç sunulmamış) da kapılabilir ──
    [Fact]
    public async Task Take_Acik_Vardiya_Open_Shift_Kapilir()
    {
        await SetupAsync();
        await SetModeAsync(PoolApprovalMode.Open);
        var shiftId = await AddShiftAsync(null, _baristaPositionId, ShiftStatus.Published, D(6, 9), D(6, 13));

        var result = await TakeHandler(_peer).Handle(new TakeShiftCommand(shiftId), CancellationToken.None);

        Assert.Equal((int)ShiftStatus.Filled, result.ShiftStatus);
        var savedShift = await _db.Shifts.FirstAsync(s => s.Id == shiftId);
        Assert.Equal(_peer, savedShift.UserId);
    }

    // ── Çakışan vardiyayı kapayamaz → İş Kanunu hard-block (InvalidOperationException → 400) ──
    [Fact]
    public async Task Take_Cakisan_Vardiya_400()
    {
        await SetupAsync();
        await SetModeAsync(PoolApprovalMode.Open);
        // _peer'in zaten 09–13 arası kendi vardiyası var.
        await AddShiftAsync(_peer, _baristaPositionId, ShiftStatus.Published, D(7, 9), D(7, 13));
        // Havuzdaki vardiya 11–15 → çakışır.
        var poolShiftId = await AddShiftAsync(_giver, _baristaPositionId, ShiftStatus.UpForGrabs, D(7, 11), D(7, 15));

        var error = await Assert.ThrowsAsync<InvalidOperationException>(() =>
            TakeHandler(_peer).Handle(new TakeShiftCommand(poolShiftId), CancellationToken.None));
        Assert.Equal("Bu saatlerde zaten bir vardiyan var.", error.Message);   // alan kişiye "sen" denir

        var savedShift = await _db.Shifts.FirstAsync(s => s.Id == poolShiftId);
        Assert.Equal(ShiftStatus.UpForGrabs, savedShift.Status);   // değişmedi
        Assert.Equal(0, await _db.ShiftSwaps.CountAsync());
    }

    // ── Yanlış pozisyondaki vardiyayı kapayamaz → 403 (rol bazlı görünürlük) ──
    [Fact]
    public async Task Take_Yanlis_Pozisyon_403()
    {
        await SetupAsync();
        await SetModeAsync(PoolApprovalMode.Open);
        // Barista pozisyonlu vardiya; ama kasiyer pozisyonlu kullanıcı kapmaya çalışıyor.
        var shiftId = await AddShiftAsync(_giver, _baristaPositionId, ShiftStatus.UpForGrabs, D(8, 9), D(8, 13));

        await Assert.ThrowsAsync<ForbiddenAccessException>(() =>
            TakeHandler(_wrongPosUser).Handle(new TakeShiftCommand(shiftId), CancellationToken.None));
    }

    // ── Kapalı modda kapayamaz → 403 ──
    [Fact]
    public async Task Take_Kapali_Mod_403()
    {
        await SetupAsync();
        await SetModeAsync(PoolApprovalMode.Closed);
        var shiftId = await AddShiftAsync(_giver, _baristaPositionId, ShiftStatus.UpForGrabs, D(8, 9), D(8, 13));

        await Assert.ThrowsAsync<ForbiddenAccessException>(() =>
            TakeHandler(_peer).Handle(new TakeShiftCommand(shiftId), CancellationToken.None));
    }

    // ── ApprovalRequired'da kap → swap Pending, Shift DEĞİŞMEZ ──
    [Fact]
    public async Task Take_ApprovalRequired_Pending_Shift_Degismez()
    {
        await SetupAsync();
        await SetModeAsync(PoolApprovalMode.ApprovalRequired);
        var shiftId = await AddShiftAsync(_giver, _baristaPositionId, ShiftStatus.UpForGrabs, D(9, 9), D(9, 13));

        var result = await TakeHandler(_peer).Handle(new TakeShiftCommand(shiftId), CancellationToken.None);

        Assert.Equal((int)SwapStatus.Pending, result.Status);
        var savedShift = await _db.Shifts.FirstAsync(s => s.Id == shiftId);
        Assert.Equal(ShiftStatus.UpForGrabs, savedShift.Status);   // değişmedi
        Assert.Equal(_giver, savedShift.UserId);                   // sahiplik değişmedi
    }

    // ─────────────────────────── DECIDE ───────────────────────────

    // ── Onay: bekleyen Take onaylanır → mutasyon ONAY ANINDA gerçekleşir ──
    [Fact]
    public async Task Approve_Take_Mutasyon_Gerceklesir()
    {
        await SetupAsync();
        await SetModeAsync(PoolApprovalMode.ApprovalRequired);
        var shiftId = await AddShiftAsync(_giver, _baristaPositionId, ShiftStatus.UpForGrabs, D(10, 9), D(10, 13));
        var take = await TakeHandler(_peer).Handle(new TakeShiftCommand(shiftId), CancellationToken.None);

        // Onay öncesi shift hâlâ değişmemiş olmalı.
        Assert.Equal(_giver, (await _db.Shifts.FirstAsync(s => s.Id == shiftId)).UserId);

        var result = await DecideHandler(_managerId).Handle(
            new DecideShiftSwapCommand(take.Id, SwapDecision.Approve), CancellationToken.None);

        Assert.Equal("Approved", result.Status);
        Assert.Equal((int)ShiftStatus.Filled, result.ShiftStatus);

        var savedShift = await _db.Shifts.FirstAsync(s => s.Id == shiftId);
        Assert.Equal(_peer, savedShift.UserId);   // mutasyon onay anında
        Assert.Equal(ShiftStatus.Filled, savedShift.Status);

        // Talep edene onay bildirimi.
        Assert.EndsWith("vardiyasını alma talebin onaylandı.",
            (await _db.Notifications.SingleAsync(n => n.UserId == _peer && n.Type == NotificationType.ShiftPoolApproved)).Message);
        // Yöneticiye giden istek kimin, hangi vardiya için olduğunu söyler.
        Assert.All(await _db.Notifications.Where(n => n.Type == NotificationType.ShiftPoolActionRequested).ToListAsync(),
            n => { Assert.StartsWith("U-", n.Message); Assert.Contains(" Ekim ", n.Message); });
    }

    // ── ŞART 1 (KRİTİK): Onay anında ShiftRuleChecker TEKRAR koşar ──
    // ApprovalRequired'da _peer bir vardiya kapmak istedi (o an temizdi, Pending).
    // BEKLERKEN _peer'e çakışan başka vardiya atandı. Yönetici onaylamaya kalkınca
    // re-check çakışmayı yakalar → onay REDDEDİLİR (ilk yeşil kontrol geçersiz).
    [Fact]
    public async Task Approve_Take_State_Drift_Onay_Aninda_Cakisma_Ile_Reddedilir()
    {
        await SetupAsync();
        await SetModeAsync(PoolApprovalMode.ApprovalRequired);
        var poolShiftId = await AddShiftAsync(_giver, _baristaPositionId, ShiftStatus.UpForGrabs, D(11, 11), D(11, 15));

        // Take anında _peer'in çakışan vardiyası YOK → temiz geçer, Pending olur.
        var take = await TakeHandler(_peer).Handle(new TakeShiftCommand(poolShiftId), CancellationToken.None);
        Assert.Equal((int)SwapStatus.Pending, take.Status);

        // Onay BEKLERKEN _peer'e çakışan bir vardiya atandı (11:00–15:00 ile kesişen 09–13).
        await AddShiftAsync(_peer, _baristaPositionId, ShiftStatus.Published, D(11, 9), D(11, 13));

        // Onay → re-check çakışmayı yakalar → hata.
        var error = await Assert.ThrowsAsync<InvalidOperationException>(() =>
            DecideHandler(_managerId).Handle(
                new DecideShiftSwapCommand(take.Id, SwapDecision.Approve), CancellationToken.None));
        Assert.Equal("Bu kişinin bu saatlerde zaten bir vardiyası var.", error.Message);

        // Onay uygulanmadı: swap hâlâ Pending, havuz vardiyası hâlâ UpForGrabs (giver'da).
        var savedSwap = await _db.ShiftSwaps.FirstAsync(s => s.Id == take.Id);
        Assert.Equal(SwapStatus.Pending, savedSwap.Status);
        var savedShift = await _db.Shifts.FirstAsync(s => s.Id == poolShiftId);
        Assert.Equal(ShiftStatus.UpForGrabs, savedShift.Status);
        Assert.Equal(_giver, savedShift.UserId);
    }

    // ── Red: talep reddedilir, Shift değişmez, talep edene bildirim ──
    [Fact]
    public async Task Reject_Talep_Shift_Degismez_Bildirim_Gider()
    {
        await SetupAsync();
        await SetModeAsync(PoolApprovalMode.ApprovalRequired);
        var shiftId = await AddShiftAsync(_giver, _baristaPositionId, ShiftStatus.UpForGrabs, D(12, 9), D(12, 13));
        var take = await TakeHandler(_peer).Handle(new TakeShiftCommand(shiftId), CancellationToken.None);

        var result = await DecideHandler(_managerId).Handle(
            new DecideShiftSwapCommand(take.Id, SwapDecision.Reject), CancellationToken.None);

        Assert.Equal("Rejected", result.Status);
        var savedShift = await _db.Shifts.FirstAsync(s => s.Id == shiftId);
        Assert.Equal(ShiftStatus.UpForGrabs, savedShift.Status);   // değişmedi
        Assert.Equal(_giver, savedShift.UserId);
        Assert.Equal(1, await _db.Notifications.CountAsync(
            n => n.UserId == _peer && n.Type == NotificationType.ShiftPoolRejected));
    }

    // ── Sonuçlanmış talep tekrar karara alınamaz (state machine) ──
    [Fact]
    public async Task Sonuclanmis_Talep_Tekrar_Karara_Alinamaz()
    {
        await SetupAsync();
        await SetModeAsync(PoolApprovalMode.ApprovalRequired);
        var shiftId = await AddShiftAsync(_giver, _baristaPositionId, ShiftStatus.UpForGrabs, D(13, 9), D(13, 13));
        var take = await TakeHandler(_peer).Handle(new TakeShiftCommand(shiftId), CancellationToken.None);

        await DecideHandler(_managerId).Handle(
            new DecideShiftSwapCommand(take.Id, SwapDecision.Reject), CancellationToken.None);

        // Zaten Rejected → tekrar onaylanamaz.
        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            DecideHandler(_managerId).Handle(
                new DecideShiftSwapCommand(take.Id, SwapDecision.Approve), CancellationToken.None));
    }

    // ─────────────────────────── ALAN KİŞİNİN ENGELLERİ ───────────────────────────

    private async Task AddLeaveAsync(Guid userId, DateTime day)
    {
        var d = DateOnly.FromDateTime(day);
        _db.TimeOffRequests.Add(new TimeOffRequest { UserId = userId, StartDate = d, EndDate = d, Status = TimeOffStatus.Approved });
        await _db.SaveChangesAsync();
    }

    [Fact]
    public async Task Izinli_Kisi_Havuzdan_Alamaz_Ertesi_Gune_Sarkan_Vardiya_Da_Sayilir()
    {
        await SetupAsync();
        await SetModeAsync(PoolApprovalMode.Open);
        await AddLeaveAsync(_peer, D(18, 0));
        var sameDay = await AddShiftAsync(_giver, _baristaPositionId, ShiftStatus.UpForGrabs, D(18, 9), D(18, 13));
        var overnight = await AddShiftAsync(null, _baristaPositionId, ShiftStatus.Published, D(17, 20), D(18, 2));

        foreach (var id in new[] { sameDay, overnight })
        {
            var e = await Assert.ThrowsAsync<InvalidOperationException>(() =>
                TakeHandler(_peer).Handle(new TakeShiftCommand(id), CancellationToken.None));
            Assert.Contains("iznin var", e.Message);
        }
    }

    [Fact]
    public async Task Talep_Beklerken_Izin_Onaylanirsa_Yonetici_Onaylayamaz_Ve_Nedenini_Gorur()
    {
        await SetupAsync();
        await SetModeAsync(PoolApprovalMode.ApprovalRequired);
        var id = await AddShiftAsync(_giver, _baristaPositionId, ShiftStatus.UpForGrabs, D(19, 9), D(19, 13));
        var take = await TakeHandler(_peer).Handle(new TakeShiftCommand(id), CancellationToken.None);
        await Assert.ThrowsAsync<InvalidOperationException>(() =>   // aynı vardiya iki kez istenmez
            TakeHandler(_peer).Handle(new TakeShiftCommand(id), CancellationToken.None));
        await AddLeaveAsync(_peer, D(19, 0));
        await AddShiftAsync(_peer, _baristaPositionId, ShiftStatus.Published, D(19, 12), D(19, 16));

        var row = Assert.Single(await new PendingShiftSwapsHandler(_db, new FakeCurrentUserProvider { CurrentUserId = _ownerId })
            .Handle(new PendingShiftSwapsQuery(), CancellationToken.None));
        Assert.Contains(row.Warnings, w => w.Contains("başka bir vardiyası var"));
        Assert.Contains(row.Warnings, w => w.Contains("onaylı izni var"));

        _db.Shifts.Remove(await _db.Shifts.SingleAsync(s => s.UserId == _peer));   // yalnız izin kalsın
        await _db.SaveChangesAsync();
        var e = await Assert.ThrowsAsync<InvalidOperationException>(() => DecideHandler(_managerId).Handle(
            new DecideShiftSwapCommand(take.Id, SwapDecision.Approve), CancellationToken.None));
        Assert.Contains("izni var", e.Message);
        Assert.Equal(_giver, (await _db.Shifts.FirstAsync(s => s.Id == id)).UserId);
    }

    [Fact]
    public async Task Musait_Degilim_Diyen_Alirsa_Onaysiz_Modda_Bile_Yoneticiye_Duser()
    {
        await SetupAsync();
        await SetModeAsync(PoolApprovalMode.Open);
        _db.Availabilities.Add(new Availability
        {
            UserId = _peer, DayOfWeek = D(20, 0).DayOfWeek, StartTime = new TimeOnly(8, 0), EndTime = new TimeOnly(12, 0),
            Status = AvailabilityStatus.Approved
        });
        await _db.SaveChangesAsync();
        var id = await AddShiftAsync(_giver, _baristaPositionId, ShiftStatus.UpForGrabs, D(20, 9), D(20, 13));

        var take = await TakeHandler(_peer).Handle(new TakeShiftCommand(id), CancellationToken.None);

        Assert.Equal((int)SwapStatus.Pending, take.Status);
        var row = Assert.Single(await new PendingShiftSwapsHandler(_db, new FakeCurrentUserProvider { CurrentUserId = _ownerId })
            .Handle(new PendingShiftSwapsQuery(), CancellationToken.None));
        Assert.Contains(row.Warnings, w => w.Contains("müsait olmadığını"));
        await DecideHandler(_managerId).Handle(new DecideShiftSwapCommand(take.Id, SwapDecision.Approve), CancellationToken.None);
        Assert.Equal(_peer, (await _db.Shifts.FirstAsync(s => s.Id == id)).UserId);
    }

    [Fact]
    public async Task Saati_Gecmis_Talep_Onay_Bekleyenlerde_Gorunmez()
    {
        await SetupAsync();
        await SetModeAsync(PoolApprovalMode.ApprovalRequired);
        var id = await AddShiftAsync(_giver, _baristaPositionId, ShiftStatus.UpForGrabs, D(21, 9), D(21, 13));
        await TakeHandler(_peer).Handle(new TakeShiftCommand(id), CancellationToken.None);
        var shift = await _db.Shifts.SingleAsync(s => s.Id == id);
        shift.StartTime = BusinessTime.Now().AddDays(-1);
        shift.EndTime = shift.StartTime.AddHours(4);
        await _db.SaveChangesAsync();

        Assert.Empty(await new PendingShiftSwapsHandler(_db, new FakeCurrentUserProvider { CurrentUserId = _ownerId })
            .Handle(new PendingShiftSwapsQuery(), CancellationToken.None));
    }

    [Fact]
    public async Task Bitmis_Vardiya_Alinamaz_Sunulamaz()
    {
        await SetupAsync();
        await SetModeAsync(PoolApprovalMode.Open);
        var start = BusinessTime.Now().AddDays(-2);
        var open = await AddShiftAsync(null, _baristaPositionId, ShiftStatus.Published, start, start.AddHours(6));
        var mine = await AddShiftAsync(_giver, _baristaPositionId, ShiftStatus.Published, start, start.AddHours(6));
        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            TakeHandler(_peer).Handle(new TakeShiftCommand(open), CancellationToken.None));
        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            GiveHandler(_giver).Handle(new GiveShiftCommand(mine, "Sınavım var"), CancellationToken.None));
    }

    [Fact]
    public async Task Biri_Onaylaninca_Ayni_Vardiyayi_Isteyen_Digerinin_Talebi_Kapanir()
    {
        await SetupAsync();
        await SetModeAsync(PoolApprovalMode.ApprovalRequired);
        var other = await AddUserAsync((await _db.Roles.FirstAsync(r => r.Type == RoleType.Staff)).Id, _branchA, _baristaPositionId);
        var id = await AddShiftAsync(_giver, _baristaPositionId, ShiftStatus.UpForGrabs, D(21, 9), D(21, 13));
        var first = await TakeHandler(_peer).Handle(new TakeShiftCommand(id), CancellationToken.None);
        var second = await TakeHandler(other).Handle(new TakeShiftCommand(id), CancellationToken.None);

        await DecideHandler(_managerId).Handle(new DecideShiftSwapCommand(first.Id, SwapDecision.Approve), CancellationToken.None);

        Assert.Equal(SwapStatus.Approved, (await _db.ShiftSwaps.FirstAsync(s => s.Id == first.Id)).Status);
        Assert.Equal(SwapStatus.Rejected, (await _db.ShiftSwaps.FirstAsync(s => s.Id == second.Id)).Status);
        Assert.Contains("artık açık değil", (await _db.Notifications.SingleAsync(n => n.UserId == other && n.Type == NotificationType.ShiftPoolRejected)).Message);
        Assert.Equal(ShiftStatus.Filled, (await _db.Shifts.FirstAsync(s => s.Id == id)).Status);
    }

    // ─────────────────────────── WITHDRAW ───────────────────────────

    private Task Withdraw(Guid callerId, Guid shiftId)
        => new WithdrawShiftHandler(_db, new FakeCurrentUserProvider { CurrentUserId = callerId })
            .Handle(new WithdrawShiftCommand(shiftId), CancellationToken.None);

    private Task<IReadOnlyList<MyPoolOfferDto>> Offers(Guid callerId)
        => new MyPoolOffersHandler(_db, new FakeCurrentUserProvider { CurrentUserId = callerId })
            .Handle(new MyPoolOffersQuery(), CancellationToken.None);

    [Fact]
    public async Task Geri_Cekilen_Vardiya_Yayina_Doner_Alinamaz_Ve_Yeniden_Sunulabilir()
    {
        await SetupAsync();
        await SetModeAsync(PoolApprovalMode.Open);
        var id = await AddShiftAsync(_giver, _baristaPositionId, ShiftStatus.Published, D(14, 9), D(14, 13));
        await GiveHandler(_giver).Handle(new GiveShiftCommand(id, "Sınavım var"), CancellationToken.None);
        Assert.False(Assert.Single(await Offers(_giver)).AwaitingApproval);
        Assert.Empty(await Offers(_peer));

        await Withdraw(_giver, id);

        var shift = await _db.Shifts.FirstAsync(s => s.Id == id);
        Assert.Equal(ShiftStatus.Published, shift.Status);
        Assert.Equal(_giver, shift.UserId);
        Assert.Equal(SwapStatus.Withdrawn, (await _db.ShiftSwaps.SingleAsync()).Status);
        Assert.Empty(await Offers(_giver));
        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            TakeHandler(_peer).Handle(new TakeShiftCommand(id), CancellationToken.None));
        await Assert.ThrowsAsync<InvalidOperationException>(() => Withdraw(_giver, id));

        await GiveHandler(_giver).Handle(new GiveShiftCommand(id, "Sınavım var"), CancellationToken.None);
        Assert.Equal(ShiftStatus.UpForGrabs, (await _db.Shifts.FirstAsync(s => s.Id == id)).Status);
    }

    [Fact]
    public async Task Onay_Bekleyen_Sunma_Talebi_Geri_Cekilir_Yonetici_Onaylayamaz()
    {
        await SetupAsync();
        await SetModeAsync(PoolApprovalMode.ApprovalRequired);
        var id = await AddShiftAsync(_giver, _baristaPositionId, ShiftStatus.Published, D(15, 9), D(15, 13));
        var give = await GiveHandler(_giver).Handle(new GiveShiftCommand(id, "Sınavım var"), CancellationToken.None);
        Assert.True(Assert.Single(await Offers(_giver)).AwaitingApproval);
        // Onay beklerken ikinci kez sunulamaz.
        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            GiveHandler(_giver).Handle(new GiveShiftCommand(id, "Sınavım var"), CancellationToken.None));

        await Withdraw(_giver, id);

        Assert.Empty(await Offers(_giver));
        await Assert.ThrowsAsync<InvalidOperationException>(() => DecideHandler(_managerId).Handle(
            new DecideShiftSwapCommand(give.Id, SwapDecision.Approve), CancellationToken.None));
        Assert.Equal(ShiftStatus.Published, (await _db.Shifts.FirstAsync(s => s.Id == id)).Status);
    }

    [Fact]
    public async Task Geri_Cekince_Bekleyen_Alma_Talebi_Kapanir_Ve_Kisiye_Haber_Gider()
    {
        await SetupAsync();
        await SetModeAsync(PoolApprovalMode.ApprovalRequired);
        var id = await AddShiftAsync(_giver, _baristaPositionId, ShiftStatus.UpForGrabs, D(16, 9), D(16, 13));
        var take = await TakeHandler(_peer).Handle(new TakeShiftCommand(id), CancellationToken.None);

        await Withdraw(_giver, id);

        Assert.Equal(SwapStatus.Rejected, (await _db.ShiftSwaps.FirstAsync(s => s.Id == take.Id)).Status);
        var note = await _db.Notifications.SingleAsync(n => n.UserId == _peer);
        Assert.Equal(NotificationType.ShiftPoolRejected, note.Type);
        Assert.Contains("16 Ekim Cumartesi 09:00", note.Message);
    }

    [Fact]
    public async Task Alinmis_Ya_Da_Baskasinin_Vardiyasi_Geri_Cekilemez()
    {
        await SetupAsync();
        await SetModeAsync(PoolApprovalMode.Open);
        var id = await AddShiftAsync(_giver, _baristaPositionId, ShiftStatus.Published, D(17, 9), D(17, 13));
        await GiveHandler(_giver).Handle(new GiveShiftCommand(id, "Sınavım var"), CancellationToken.None);

        await Assert.ThrowsAsync<ForbiddenAccessException>(() => Withdraw(_peer, id));

        await TakeHandler(_peer).Handle(new TakeShiftCommand(id), CancellationToken.None);
        var ex = await Assert.ThrowsAsync<InvalidOperationException>(() => Withdraw(_giver, id));
        Assert.Contains("aldı", ex.Message);
        // Alan kişi için de vardiya havuzda değildir.
        await Assert.ThrowsAsync<InvalidOperationException>(() => Withdraw(_peer, id));
        Assert.Equal(_peer, (await _db.Shifts.FirstAsync(s => s.Id == id)).UserId);
    }

    [Fact]
    public async Task Havuz_Kapatilsa_Da_Vardiya_Geri_Cekilir()
    {
        await SetupAsync();
        await SetModeAsync(PoolApprovalMode.Closed);
        var id = await AddShiftAsync(_giver, _baristaPositionId, ShiftStatus.UpForGrabs, D(18, 9), D(18, 13));

        await Withdraw(_giver, id);

        Assert.Equal(ShiftStatus.Published, (await _db.Shifts.FirstAsync(s => s.Id == id)).Status);
    }

    // ─────────────────────── BIRAKMA AÇIKLAMASI ───────────────────────

    private async Task<PendingShiftSwapDto> PendingRowAsync(SwapType type) => Assert.Single(
        await new PendingShiftSwapsHandler(_db, new FakeCurrentUserProvider { CurrentUserId = _ownerId })
            .Handle(new PendingShiftSwapsQuery(), CancellationToken.None), r => r.Type == (int)type);

    private async Task<ShiftPoolItemDto> PoolRowAsync(Guid callerId) => Assert.Single(
        await new ListShiftPoolHandler(_db, new FakeCurrentUserProvider { CurrentUserId = callerId })
            .Handle(new ListShiftPoolQuery(), CancellationToken.None));

    private async Task<string?> PoolNoteAsync(Guid callerId) => Assert.Single(
        await new ListShiftsHandler(_db, new FakeCurrentUserProvider { CurrentUserId = callerId })
            .Handle(new ListShiftsQuery(_branchA, D(1, 0), D(30, 0)), CancellationToken.None)).PoolNote;

    [Theory]
    [InlineData(null, false)]
    [InlineData("   ", false)]
    [InlineData("Sınavım var", true)]
    public void Aciklama_Zorunlu(string? note, bool valid)
    {
        var result = new GiveShiftValidator().Validate(new GiveShiftCommand(Guid.NewGuid(), note));
        Assert.Equal(valid, result.IsValid);
        if (!valid) Assert.Equal("Neden bıraktığını kısaca yaz.", Assert.Single(result.Errors).ErrorMessage);
    }

    [Theory]
    [InlineData(300, true)]
    [InlineData(301, false)]
    public void Aciklama_En_Fazla_300_Karakter(int length, bool valid)   // kırpılmış hâli ölçülür
        => Assert.Equal(valid, new GiveShiftValidator()
            .Validate(new GiveShiftCommand(Guid.NewGuid(), "  " + new string('a', length) + "  ")).IsValid);

    [Fact]
    public async Task Acik_Modda_Aciklama_Yalniz_Yoneticiye_Gider()
    {
        await SetupAsync();
        await SetModeAsync(PoolApprovalMode.Open);
        var id = await AddShiftAsync(_giver, _baristaPositionId, ShiftStatus.Published, D(5, 9), D(5, 13));

        await GiveHandler(_giver).Handle(new GiveShiftCommand(id, "  Sınavım var  "), CancellationToken.None);

        Assert.Equal("Sınavım var", (await _db.ShiftSwaps.SingleAsync()).Note);
        var told = await _db.Notifications.SingleAsync(n => n.Type == NotificationType.ShiftOffered);
        Assert.Equal((_managerId, id), (told.UserId, told.RelatedEntityId!.Value));
        var giver = (await _db.Users.FirstAsync(u => u.Id == _giver)).FullName;
        Assert.Equal($"{giver} 5 Ekim Salı 09:00–13:00 vardiyasını havuza bıraktı: Sınavım var", told.Message);
        Assert.DoesNotContain(await _db.Notifications.Where(n => n.UserId != _managerId).ToListAsync(),
            n => n.Message.Contains("Sınavım"));

        var offer = Assert.Single(await Offers(_giver));
        Assert.Equal("Sınavım var", offer.Note);
        Assert.False((await PoolRowAsync(_peer)).AskedByMe);
    }

    [Fact]
    public async Task Onay_Kuyrugu_Aciklamayi_Ve_Kimin_Biraktigini_Gosterir()
    {
        await SetupAsync();
        await SetModeAsync(PoolApprovalMode.ApprovalRequired);
        (await _db.Positions.FirstAsync(p => p.Id == _baristaPositionId)).ColorCode = "#aa5500";
        var id = await AddShiftAsync(_giver, _baristaPositionId, ShiftStatus.Published, D(5, 9), D(5, 13));

        var give = await GiveHandler(_giver).Handle(new GiveShiftCommand(id, "Sınavım var"), CancellationToken.None);

        Assert.EndsWith("vardiyasını bırakmak istiyor: Sınavım var", (await _db.Notifications
            .SingleAsync(n => n.UserId == _managerId)).Message);
        var row = await PendingRowAsync(SwapType.Give);
        Assert.Equal(("Sınavım var", null, null, "#aa5500"), (row.Note, row.OfferedBy, row.OfferNote, row.PositionColor));
        var offer = Assert.Single(await Offers(_giver));
        Assert.Equal(("Sınavım var", "#aa5500"), (offer.Note, offer.PositionColor));

        await DecideHandler(_managerId).Handle(new DecideShiftSwapCommand(give.Id, SwapDecision.Approve), CancellationToken.None);
        await TakeHandler(_peer).Handle(new TakeShiftCommand(id), CancellationToken.None);

        row = await PendingRowAsync(SwapType.Take);
        var giver = (await _db.Users.FirstAsync(u => u.Id == _giver)).FullName;
        Assert.Equal((null, giver, "Sınavım var"), (row.Note, row.OfferedBy, row.OfferNote));
        var item = await PoolRowAsync(_peer);
        Assert.Equal((true, "#aa5500"), (item.AskedByMe, item.PositionColor));
    }

    [Theory]
    [InlineData(PoolApprovalMode.Open, false, false)]
    [InlineData(PoolApprovalMode.ApprovalRequired, false, true)]
    [InlineData(PoolApprovalMode.Closed, true, false)]
    public async Task Havuz_Durumu(PoolApprovalMode mode, bool closed, bool needsApproval)
    {
        await SetupAsync();
        var handler = new ShiftPoolStateHandler(_db);
        Assert.Equal(new ShiftPoolStateDto(false, false), await handler.Handle(new ShiftPoolStateQuery(), CancellationToken.None));

        await SetModeAsync(mode);

        Assert.Equal(new ShiftPoolStateDto(closed, needsApproval), await handler.Handle(new ShiftPoolStateQuery(), CancellationToken.None));
    }

    [Fact]
    public async Task Cizelgede_Havuz_Aciklamasini_Yalniz_Yetkili_Gorur()
    {
        await SetupAsync();
        var id = await AddShiftAsync(_giver, _baristaPositionId, ShiftStatus.Published, D(5, 9), D(5, 13));
        await GiveHandler(_giver).Handle(new GiveShiftCommand(id, "Sınavım var"), CancellationToken.None);

        Assert.Equal("Sınavım var", await PoolNoteAsync(_managerId));
        Assert.Equal("Sınavım var", await PoolNoteAsync(_ownerId));
        Assert.Null(await PoolNoteAsync(_peer));

        // Geri çekilince açıklama çizelgede kalmaz.
        await Withdraw(_giver, id);
        Assert.Null(await PoolNoteAsync(_managerId));
    }
}
