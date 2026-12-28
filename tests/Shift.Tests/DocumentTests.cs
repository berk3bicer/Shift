using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Authorization;
using Shift.Application.Common.Exceptions;
using Shift.Application.Common.Services;
using Shift.Application.Features.Documents;
using Shift.Domain.Entities;
using Shift.Infrastructure.Background;
using Shift.Infrastructure.Persistence;
using ShiftEntity = Shift.Domain.Entities.Shift;

namespace Shift.Tests;

// Personel belge takibi: var/yok ve son tarih; dosyalar ve yetkiler DocumentFileTests'te.
public class DocumentTests
{
    private readonly Guid _t = Guid.NewGuid();
    private readonly DateOnly _today = DateOnly.FromDateTime(BusinessTime.Now());
    private ShiftDbContext _db = null!;
    private Guid _branch, _ayse, _can, _lead, _manager, _owner, _bar, _kasa;

    private async Task SetupAsync()
    {
        _db = new ShiftDbContext(
            new DbContextOptionsBuilder<ShiftDbContext>().UseInMemoryDatabase(Guid.NewGuid().ToString()).Options,
            new FakeTenantProvider { CurrentTenantId = _t });
        var branch = new Branch { TenantId = _t, Name = "Kadıköy" };
        var (bar, kasa) = (new Position { TenantId = _t, Name = "Bar" }, new Position { TenantId = _t, Name = "Kasa" });
        var roles = Enum.GetValues<RoleType>().ToDictionary(r => r, r => new Role { Type = r, Name = r.ToString() });
        _db.AddRange(branch, bar, kasa, new Tenant { Id = _t, Name = "K", PaidUntil = DateTime.UtcNow.AddYears(1) });
        _db.AddRange(roles.Values);
        Guid Person(string n, RoleType r, Guid? position = null)
        {
            var u = new User { TenantId = _t, FullName = n, Email = n + "@x.com", PasswordHash = "x", IsActive = true, PositionId = position };
            _db.AddRange(u, new UserRole { TenantId = _t, UserId = u.Id, RoleId = roles[r].Id });
            if (r != RoleType.Owner) _db.Add(new UserBranch { TenantId = _t, UserId = u.Id, BranchId = branch.Id });
            return u.Id;
        }
        (_branch, _bar, _kasa) = (branch.Id, bar.Id, kasa.Id);
        (_ayse, _can) = (Person("Ayşe", RoleType.Staff, bar.Id), Person("Can", RoleType.Staff, kasa.Id));
        (_lead, _manager, _owner) = (Person("Kıdemli", RoleType.AssistantManager), Person("Müdür", RoleType.Manager), Person("Sahip", RoleType.Owner));
        await _db.SaveChangesAsync();
    }

    private DocumentHandlers H(Guid? u = null) => new(_db, new FakeCurrentUserProvider { CurrentUserId = u ?? _owner });
    private DocumentFileHandlers F(Guid u) => new(_db, new FakeCurrentUserProvider { CurrentUserId = u }, null!, new DocumentTrash());
    private Task<Guid> Type(string name, bool expiry = false, bool warn = false, Guid? position = null, Guid? id = null)
        => H().Handle(new SaveDocumentTypeCommand(id, name, position, expiry, warn), default);
    private Task Mark(Guid user, Guid type, DateOnly? until = null, bool received = true) => H().Handle(new MarkDocumentCommand(user, type, received, until), default);
    private async Task<DocumentPersonDto> Person(Guid id) => (await H().Handle(new DocumentBoardQuery(_branch), default)).People.Single(p => p.UserId == id);

    [Theory]
    [InlineData("Sağlık raporu", true)]
    [InlineData("SAĞLIK RAPORU", true)]
    [InlineData("Portör muayenesi", true)]
    [InlineData("Adli sicil kaydı", true)]
    [InlineData("Tetanos aşısı", true)]
    [InlineData("İş sağlığı ve güvenliği eğitimi", false)]
    [InlineData("Hijyen eğitimi belgesi", false)]
    [InlineData("Başarı belgesi", false)]
    [InlineData("SGK işe giriş bildirgesi", false)]
    public void Ozel_Nitelikli_Veri_Iceren_Belge_Acilamaz(string name, bool blocked)
        => Assert.Equal(!blocked, new SaveDocumentTypeValidator().Validate(new SaveDocumentTypeCommand(null, name, null, false, false)).IsValid);

    [Fact]
    public async Task Eksik_Var_Yaklasan_Ve_Dolan_Belge()
    {
        await SetupAsync();
        var (contract, safety) = (await Type("İş sözleşmesi"), await Type("İSG", expiry: true));
        Assert.All((await Person(_ayse)).Documents, d => Assert.Equal(DocumentState.Missing, d.State));
        async Task<DocumentState> After(DateOnly? until) { await Mark(_ayse, safety, until); return (await Person(_ayse)).Documents.Single(d => d.TypeId == safety).State; }
        Assert.Equal(DocumentState.Ok, await After(null));
        Assert.Equal(DocumentState.Ok, await After(_today.AddDays(31)));
        Assert.Equal(DocumentState.Expiring, await After(_today.AddDays(30)));
        Assert.Equal(DocumentState.Expiring, await After(_today));
        Assert.Equal(DocumentState.Expired, await After(_today.AddDays(-1)));
        await Mark(_ayse, contract, _today);   // süresi olmayan belgeye tarih yazılmaz
        Assert.Null((await Person(_ayse)).Documents.Single(d => d.TypeId == contract).ExpiresOn);
        await Mark(_ayse, contract, received: false);
        Assert.Equal(DocumentState.Missing, (await Person(_ayse)).Documents.Single(d => d.TypeId == contract).State);
        Assert.DoesNotContain((await H().Handle(new DocumentBoardQuery(_branch), default)).People, p => p.UserId == _owner);
        // Süre takibi kapanınca eski tarih "doldu" demeye devam etmez.
        await Type("İSG", expiry: false, id: safety);
        Assert.Equal(DocumentState.Ok, (await Person(_ayse)).Documents.Single(d => d.TypeId == safety).State);
    }

    [Fact]
    public async Task Pozisyona_Ozel_Belge_Yalniz_O_Pozisyondan_Beklenir()
    {
        await SetupAsync();
        await Type("Barista sertifikası", position: _bar);
        Assert.Single((await Person(_ayse)).Documents);
        Assert.Empty((await Person(_can)).Documents);
        Assert.Single(await F(_ayse).Handle(new MyDocumentsQuery(), default));
        await Assert.ThrowsAsync<InvalidOperationException>(() => Type(" barista sertifikası "));
    }

    [Fact]
    public async Task Silinen_Belgenin_Kisisel_Kaydi_Da_Silinir()
    {
        await SetupAsync();
        var type = await Type("Sözleşme");
        await Mark(_ayse, type);
        await H().Handle(new DeleteDocumentTypeCommand(type), default);
        Assert.Empty(_db.StaffDocuments);
        Assert.Empty(_db.DocumentTypes);
    }

    [Fact]
    public async Task Kimin_Nesi_Eksik_Izinsize_Kapali()
    {
        await SetupAsync();
        Task Allow(Guid u, object r) => new AccessPolicy(_db, new FakeCurrentUserProvider { CurrentUserId = u }).CheckAsync(r, default);
        foreach (var u in new[] { _manager, _lead, _ayse })
        {
            await Assert.ThrowsAsync<ForbiddenAccessException>(() => Allow(u, new DocumentBoardQuery(_branch)));
            await Assert.ThrowsAsync<ForbiddenAccessException>(() => Allow(u, new MarkDocumentCommand(_ayse, _bar, true, null)));
            await Allow(u, new MyDocumentsQuery());
        }
        await Allow(_owner, new DocumentBoardQuery(_branch));
        await Allow(_lead, new ScheduleDocumentsQuery(_branch, default, default));
        await Assert.ThrowsAsync<ForbiddenAccessException>(() => Allow(_ayse, new ScheduleDocumentsQuery(_branch, default, default)));
    }

    [Fact]
    public async Task Cizelge_Yalniz_Uyar_Denen_Belgenin_Eksigini_Yazar()
    {
        await SetupAsync();
        var (hygiene, contract) = (await Type("Hijyen", expiry: true, warn: true), await Type("Sözleşme"));
        var day = _today.AddDays(5).ToDateTime(new TimeOnly(9, 0), DateTimeKind.Utc);
        foreach (var u in new[] { _ayse, _can, _owner })
            _db.Add(new ShiftEntity { TenantId = _t, BranchId = _branch, UserId = u, PositionId = _bar, StartTime = day, EndTime = day.AddHours(8), Status = ShiftStatus.Draft });
        await _db.SaveChangesAsync();
        Task<IReadOnlyList<ScheduleDocumentDto>> Week() => H(_lead).Handle(new ScheduleDocumentsQuery(_branch, day.Date, day.Date.AddDays(7)), default);
        Assert.Empty(await Week());                                // henüz kimse işaretlenmedi
        await Mark(_ayse, contract);
        await Mark(_ayse, hygiene, _today.AddDays(5));
        Assert.Equal(["Can"], (await Week()).Single().People);     // sahip sayılmaz
        await Mark(_ayse, hygiene, _today.AddDays(4));             // vardiya günü dolmuş olacak
        Assert.Equal(["Ayşe", "Can"], (await Week()).Single().People);
    }

    [Fact]
    public async Task Suresi_Dolan_Belge_Bir_Kez_Hatirlatilir_Yenilenince_Yeniden()
    {
        await SetupAsync();
        var type = await Type("İSG eğitimi", expiry: true);
        await Mark(_ayse, type, _today.AddDays(20));
        await Mark(_can, type, _today.AddDays(45));
        DateTime At(int day, int hour) => _today.AddDays(day).ToDateTime(new TimeOnly(hour, 0), DateTimeKind.Utc);
        async Task<List<Guid>> Sent()
        {
            var all = await _db.Notifications.Where(n => n.Type == NotificationType.DocumentExpiring).ToListAsync();
            return all.Select(n => n.UserId).Order().ToList();
        }
        await ReminderSweep.RunAsync(_db, At(0, 8), default);
        Assert.Empty(await Sent());                                // sabahın köründe değil
        await ReminderSweep.RunAsync(_db, At(0, 11), default);
        await ReminderSweep.RunAsync(_db, At(1, 11), default);
        Assert.Equal(new[] { _ayse, _owner }.Order(), await Sent());
        await Mark(_ayse, type, _today.AddDays(25));
        await ReminderSweep.RunAsync(_db, At(2, 11), default);
        Assert.Equal(4, (await Sent()).Count);
    }
}
