using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Services;
using Shift.Application.Features.Shifts.Update;
using Shift.Domain.Entities;
using Shift.Infrastructure.Persistence;
using ShiftEntity = Shift.Domain.Entities.Shift;

namespace Shift.Tests;

public class UpdateShiftTests
{
    private static async Task<(ShiftDbContext db, Guid branchId, Guid positionId, Guid userId)>
        SetupAsync()
    {
        var tenantId = Guid.NewGuid();
        var tenantProvider = new FakeTenantProvider { CurrentTenantId = tenantId };
        var options = new DbContextOptionsBuilder<ShiftDbContext>()
            .UseInMemoryDatabase(databaseName: Guid.NewGuid().ToString())
            .Options;
        var db = new ShiftDbContext(options, tenantProvider);

        var branch = new Branch { TenantId = tenantId, Name = "Test Sube" };
        var position = new Position { TenantId = tenantId, Name = "Barista" };
        var user = new User { TenantId = tenantId, FullName = "Personel", Email = "p@x.com", PasswordHash = "x" };
        db.Branches.Add(branch);
        db.Positions.Add(position);
        db.Users.Add(user);
        await db.SaveChangesAsync();
        return (db, branch.Id, position.Id, user.Id);
    }

    private static async Task<Guid> SeedShiftAsync(
        ShiftDbContext db, Guid branchId, Guid positionId, Guid? userId,
        DateTime start, DateTime end)
    {
        var shift = new ShiftEntity
        {
            BranchId = branchId,
            PositionId = positionId,
            UserId = userId,
            StartTime = start,
            EndTime = end,
            Status = ShiftStatus.Draft
        };
        db.Shifts.Add(shift);
        await db.SaveChangesAsync();
        return shift.Id;
    }

    private static DateTime D(int day, int hour) =>
        new DateTime(2026, 7, day, hour, 0, 0, DateTimeKind.Utc);

    // ── Vardiyayı kendi saatlerine yakın güncelleme KENDİSİYLE çakışmamalı ──
    [Fact]
    public async Task Update_Kendisiyle_Cakismaz()
    {
        var (db, branchId, positionId, userId) = await SetupAsync();
        var shiftId = await SeedShiftAsync(db, branchId, positionId, userId, D(5, 9), D(5, 13));

        var handler = new UpdateShiftHandler(db, new ShiftRuleChecker(db));
        // 09-13 → 10-14 (kendi eski haline biniyor ama kendini dışlamalı)
        var cmd = new UpdateShiftCommand(shiftId, positionId, userId, D(5, 10), D(5, 14), "kaydirildi");

        var result = await handler.Handle(cmd, CancellationToken.None);

        Assert.Equal(shiftId, result.ShiftId);
        Assert.Empty(result.Warnings);
    }

    // ── BAŞKA bir vardiyayla çakışma hâlâ yakalanmalı ──
    [Fact]
    public async Task Update_Baskasiyla_Cakisinca_Hata()
    {
        var (db, branchId, positionId, userId) = await SetupAsync();
        // İki vardiya: A (09-13) güncellenecek, B (15-19) sabit
        var shiftA = await SeedShiftAsync(db, branchId, positionId, userId, D(5, 9), D(5, 13));
        await SeedShiftAsync(db, branchId, positionId, userId, D(5, 15), D(5, 19));

        var handler = new UpdateShiftHandler(db, new ShiftRuleChecker(db));
        // A'yı 14-17'ye taşı → B (15-19) ile çakışır
        var cmd = new UpdateShiftCommand(shiftA, positionId, userId, D(5, 14), D(5, 17), null);

        await Assert.ThrowsAsync<InvalidOperationException>(
            () => handler.Handle(cmd, CancellationToken.None));
    }

    // ── Olmayan vardiya güncellenince hata ──
    [Fact]
    public async Task Update_Olmayan_Vardiya_Hata()
    {
        var (db, branchId, positionId, userId) = await SetupAsync();
        var handler = new UpdateShiftHandler(db, new ShiftRuleChecker(db));
        var cmd = new UpdateShiftCommand(Guid.NewGuid(), positionId, userId, D(5, 9), D(5, 13), null);

        await Assert.ThrowsAsync<InvalidOperationException>(
            () => handler.Handle(cmd, CancellationToken.None));
    }

    // ── Yayındaki vardiya değişikliği bildirimleri (metinler TAM eşitlikle doğrulanır) ──
    private static DateTime J(int day, int hour) =>
        new DateTime(2027, 1, day, hour, 0, 0, DateTimeKind.Utc); // 5 Ocak 2027 Salı, 6 Ocak 2027 Çarşamba

    private static async Task<Guid> SeedPublishedAsync(
        ShiftDbContext db, Guid branchId, Guid positionId, Guid? userId, DateTime start, DateTime end)
    {
        var shift = new ShiftEntity
        {
            BranchId = branchId,
            PositionId = positionId,
            UserId = userId,
            StartTime = start,
            EndTime = end,
            Status = ShiftStatus.Published
        };
        db.Shifts.Add(shift);
        await db.SaveChangesAsync();
        return shift.Id;
    }

    private static async Task<Guid> AddPersonAsync(ShiftDbContext db, Guid tenantId, string name)
    {
        var user = new User { TenantId = tenantId, FullName = name, Email = $"{Guid.NewGuid()}@x.com", PasswordHash = "x" };
        db.Users.Add(user);
        await db.SaveChangesAsync();
        return user.Id;
    }

    private static async Task<Guid> AddPositionAsync(ShiftDbContext db, Guid tenantId, string name)
    {
        var position = new Position { TenantId = tenantId, Name = name };
        db.Positions.Add(position);
        await db.SaveChangesAsync();
        return position.Id;
    }

    // Yalnız vardiya bildirimleri (ShiftChanged / ShiftCancelled) — başka türler bu testleri bozmasın.
    private static async Task<List<string>> ShiftMessagesAsync(ShiftDbContext db, Guid userId)
        => await db.Notifications.IgnoreQueryFilters()
            .Where(n => n.UserId == userId && (n.Type == NotificationType.ShiftChanged || n.Type == NotificationType.ShiftCancelled))
            .Select(n => n.Message)
            .ToListAsync();

    [Fact]
    public async Task Yayinda_Ayni_Gun_Saat_Degisince_Bildirim_Metni_Tam()
    {
        var (db, branchId, positionId, userId) = await SetupAsync();
        var shiftId = await SeedPublishedAsync(db, branchId, positionId, userId, J(5, 9), J(5, 17));

        var handler = new UpdateShiftHandler(db, new ShiftRuleChecker(db));
        await handler.Handle(new UpdateShiftCommand(shiftId, positionId, userId, J(5, 10), J(5, 18), null), CancellationToken.None);

        var message = Assert.Single(await ShiftMessagesAsync(db, userId));
        Assert.Equal("5 Ocak Salı 10:00–18:00 oldu, önceki: 09:00–17:00.", message);
    }

    [Fact]
    public async Task Yayinda_Gun_de_Degisince_Onceki_Tam_Tarihle_Yazilir()
    {
        var (db, branchId, positionId, userId) = await SetupAsync();
        var shiftId = await SeedPublishedAsync(db, branchId, positionId, userId, J(5, 9), J(5, 17));

        var handler = new UpdateShiftHandler(db, new ShiftRuleChecker(db));
        await handler.Handle(new UpdateShiftCommand(shiftId, positionId, userId, J(6, 10), J(6, 18), null), CancellationToken.None);

        var message = Assert.Single(await ShiftMessagesAsync(db, userId));
        Assert.Equal("6 Ocak Çarşamba 10:00–18:00 oldu, önceki: 5 Ocak Salı 09:00–17:00.", message);
    }

    [Fact]
    public async Task Yayinda_Yalniz_Gorev_Degisince_Bildirim_Metni_Tam()
    {
        var (db, branchId, positionId, userId) = await SetupAsync();
        var kasiyer = await AddPositionAsync(db, TenantOf(db), "Kasiyer");
        var shiftId = await SeedPublishedAsync(db, branchId, positionId, userId, J(5, 9), J(5, 17));

        var handler = new UpdateShiftHandler(db, new ShiftRuleChecker(db));
        await handler.Handle(new UpdateShiftCommand(shiftId, kasiyer, userId, J(5, 9), J(5, 17), null), CancellationToken.None);

        var message = Assert.Single(await ShiftMessagesAsync(db, userId));
        Assert.Equal("5 Ocak Salı 09:00–17:00 vardiyanda görevin Kasiyer oldu.", message);
    }

    [Fact]
    public async Task Yayinda_Saat_ve_Gorev_Birlikte_Degisince_Iki_Cumle_Birlesir()
    {
        var (db, branchId, positionId, userId) = await SetupAsync();
        var kasiyer = await AddPositionAsync(db, TenantOf(db), "Kasiyer");
        var shiftId = await SeedPublishedAsync(db, branchId, positionId, userId, J(5, 9), J(5, 17));

        var handler = new UpdateShiftHandler(db, new ShiftRuleChecker(db));
        await handler.Handle(new UpdateShiftCommand(shiftId, kasiyer, userId, J(5, 10), J(5, 18), null), CancellationToken.None);

        var message = Assert.Single(await ShiftMessagesAsync(db, userId));
        Assert.Equal("5 Ocak Salı 10:00–18:00 oldu, önceki: 09:00–17:00. Görevin Kasiyer.", message);
    }

    [Fact]
    public async Task Yayinda_Kisi_Degisince_Eski_ve_Yeni_Kisiye_Ayri_Metin()
    {
        var (db, branchId, positionId, userId) = await SetupAsync();
        var tenantId = TenantOf(db);
        var yeniKisi = await AddPersonAsync(db, tenantId, "Ayşe");
        var shiftId = await SeedPublishedAsync(db, branchId, positionId, userId, J(5, 9), J(5, 17));

        var handler = new UpdateShiftHandler(db, new ShiftRuleChecker(db));
        await handler.Handle(new UpdateShiftCommand(shiftId, positionId, yeniKisi, J(5, 9), J(5, 17), null), CancellationToken.None);

        Assert.Equal("5 Ocak Salı 09:00–17:00 vardiyan başka birine verildi.",
            Assert.Single(await ShiftMessagesAsync(db, userId)));
        Assert.Equal("Sana yeni bir vardiya atandı: 5 Ocak Salı 09:00–17:00, Barista.",
            Assert.Single(await ShiftMessagesAsync(db, yeniKisi)));
    }

    [Fact]
    public async Task Yayinda_Kisi_Bosaltilinca_Eski_Kisiye_Senden_Alindi_Metni()
    {
        var (db, branchId, positionId, userId) = await SetupAsync();
        var shiftId = await SeedPublishedAsync(db, branchId, positionId, userId, J(5, 9), J(5, 17));

        var handler = new UpdateShiftHandler(db, new ShiftRuleChecker(db));
        await handler.Handle(new UpdateShiftCommand(shiftId, positionId, null, J(5, 9), J(5, 17), null), CancellationToken.None);

        Assert.Equal("5 Ocak Salı 09:00–17:00 vardiyan senden alındı.",
            Assert.Single(await ShiftMessagesAsync(db, userId)));
    }

    [Fact]
    public async Task Yayinda_Yalniz_Not_Degisince_Bildirim_Yok()
    {
        var (db, branchId, positionId, userId) = await SetupAsync();
        var shiftId = await SeedPublishedAsync(db, branchId, positionId, userId, J(5, 9), J(5, 17));

        var handler = new UpdateShiftHandler(db, new ShiftRuleChecker(db));
        await handler.Handle(new UpdateShiftCommand(shiftId, positionId, userId, J(5, 9), J(5, 17), "sadece not"), CancellationToken.None);

        Assert.Empty(await ShiftMessagesAsync(db, userId));
    }

    [Fact]
    public async Task Taslakta_Saat_Degisince_Bildirim_Yok()
    {
        var (db, branchId, positionId, userId) = await SetupAsync();
        var shiftId = await SeedShiftAsync(db, branchId, positionId, userId, J(5, 9), J(5, 17));

        var handler = new UpdateShiftHandler(db, new ShiftRuleChecker(db));
        await handler.Handle(new UpdateShiftCommand(shiftId, positionId, userId, J(5, 10), J(5, 18), null), CancellationToken.None);

        Assert.Empty(await ShiftMessagesAsync(db, userId));
    }

    private static Guid TenantOf(ShiftDbContext db) => db.Branches.IgnoreQueryFilters().Select(b => b.TenantId).First();
}