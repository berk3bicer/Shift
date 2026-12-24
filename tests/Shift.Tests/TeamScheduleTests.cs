using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Authorization;
using Shift.Application.Common.Exceptions;
using Shift.Application.Features.Shifts.Team;
using Shift.Domain.Entities;
using Shift.Infrastructure.Persistence;
using ShiftEntity = Shift.Domain.Entities.Shift;

namespace Shift.Tests;

// Personelin gördüğü ekip çizelgesi (GET /shifts/team): kendi şubesinin yayınlanmış haftası.
// Taslak, başkasının notu ve başka şube SIZMAMALI.
public class TeamScheduleTests
{
    private static readonly DateTime Monday = new(2027, 1, 4, 0, 0, 0, DateTimeKind.Utc);

    private sealed class World
    {
        public required ShiftDbContext Db;
        public required Guid Tenant, A, B, Barista, Kasa;
        public readonly Dictionary<string, Guid> Id = new();
        public readonly FakeCurrentUserProvider Cu = new();

        public async Task<TeamScheduleDto> See(string who, Guid? branch = null)
        {
            Cu.CurrentUserId = Id[who];
            var q = new TeamScheduleQuery(branch ?? A, Monday, Monday.AddDays(7));
            await new AccessPolicy(Db, Cu).CheckAsync(q, CancellationToken.None);
            return await new TeamScheduleHandler(Db, Cu).Handle(q, CancellationToken.None);
        }

        public async Task<ShiftEntity> Shift(string? who, int day, ShiftStatus status = ShiftStatus.Published, string? notes = null, Guid? branch = null)
        {
            var s = new ShiftEntity
            {
                TenantId = Tenant, BranchId = branch ?? A, PositionId = Barista, UserId = who is null ? null : Id[who],
                StartTime = Monday.AddDays(day).AddHours(9), EndTime = Monday.AddDays(day).AddHours(17), Status = status, Notes = notes
            };
            Db.Shifts.Add(s);
            await Db.SaveChangesAsync();
            return s;
        }
    }

    private static async Task<World> SetupAsync()
    {
        var tenant = Guid.NewGuid();
        var db = new ShiftDbContext(
            new DbContextOptionsBuilder<ShiftDbContext>().UseInMemoryDatabase(Guid.NewGuid().ToString()).Options,
            new FakeTenantProvider { CurrentTenantId = tenant });
        var a = new Branch { TenantId = tenant, Name = "A" };
        var b = new Branch { TenantId = tenant, Name = "B" };
        var barista = new Position { TenantId = tenant, Name = "Barista", ColorCode = "#0f4c81", HourlyRate = 100 };
        var kasa = new Position { TenantId = tenant, Name = "Kasa", HourlyRate = 90 };
        var unused = new Position { TenantId = tenant, Name = "Kullanılmayan" };
        db.AddRange(a, b, barista, kasa, unused);
        var roles = Enum.GetValues<RoleType>().ToDictionary(t => t, t => new Role { Type = t, Name = t.ToString() });
        db.AddRange(roles.Values);
        var w = new World { Db = db, Tenant = tenant, A = a.Id, B = b.Id, Barista = barista.Id, Kasa = kasa.Id };
        void Person(string name, RoleType role, Guid? position, Guid[] branches, bool active = true, bool all = false)
        {
            var u = new User { TenantId = tenant, FullName = name, Email = name + "@x.com", PasswordHash = "x", IsActive = active, PositionId = position, AllBranches = all };
            db.Users.Add(u);
            db.UserRoles.Add(new UserRole { TenantId = tenant, UserId = u.Id, RoleId = roles[role].Id });
            foreach (var br in branches) db.UserBranches.Add(new UserBranch { TenantId = tenant, UserId = u.Id, BranchId = br });
            w.Id[name] = u.Id;
        }
        Person("sahip", RoleType.Owner, null, []);
        Person("yonetici", RoleType.Manager, null, [a.Id]);
        Person("egitmen", RoleType.Trainer, barista.Id, [a.Id, b.Id]);
        Person("gezici", RoleType.Manager, barista.Id, [a.Id, b.Id], all: true);
        Person("ayse", RoleType.Staff, barista.Id, [a.Id]);
        Person("mehmet", RoleType.Staff, kasa.Id, [a.Id]);
        Person("yeni", RoleType.Staff, null, [a.Id]);
        Person("ayrilan", RoleType.Staff, barista.Id, [a.Id], active: false);
        Person("baskaSube", RoleType.Staff, barista.Id, [b.Id]);
        Person("tedarikci", RoleType.Supplier, null, [a.Id]);
        await db.SaveChangesAsync();
        return w;
    }

    [Fact]
    public async Task Personel_Ekibin_Yayinlanmis_Vardiyalarini_Gorur_Taslagi_Gormez()
    {
        var w = await SetupAsync();
        var mine = await w.Shift("ayse", 0);
        var other = await w.Shift("mehmet", 0);
        var open = await w.Shift(null, 1);
        await w.Shift("mehmet", 2, ShiftStatus.Draft);
        await w.Shift(null, 2, ShiftStatus.Draft);
        await w.Shift("mehmet", 8); // sonraki hafta

        var seen = await w.See("ayse");

        Assert.Equal(new[] { mine.Id, other.Id, open.Id }.Order(), seen.Shifts.Select(s => s.Id).Order());
        Assert.Null(seen.Shifts.Single(s => s.Id == open.Id).UserId);
    }

    [Fact]
    public async Task Not_Yalniz_Vardiyanin_Sahibine_Doner()
    {
        var w = await SetupAsync();
        await w.Shift("ayse", 0, notes: "Anahtar sende");
        await w.Shift("mehmet", 0, notes: "Geç gelme");
        await w.Shift(null, 1, notes: "Yalnız yönetici notu");

        var seen = await w.See("ayse");

        Assert.Equal(["Anahtar sende"], seen.Shifts.Where(s => s.Notes != null).Select(s => s.Notes!));
    }

    [Fact]
    public async Task Baskasinin_Vardiyasini_Havuza_Koydugu_Soylenmez()
    {
        var w = await SetupAsync();
        var mine = await w.Shift("ayse", 0, ShiftStatus.UpForGrabs);
        var other = await w.Shift("mehmet", 0, ShiftStatus.UpForGrabs);

        var seen = (await w.See("ayse")).Shifts.ToDictionary(s => s.Id, s => (ShiftStatus)s.Status);

        Assert.Equal(ShiftStatus.UpForGrabs, seen[mine.Id]);
        Assert.Equal(ShiftStatus.Published, seen[other.Id]);
    }

    [Fact]
    public async Task Satirlar_Yoneticinin_Tablosuyla_Ayni_Kisilerden_Olusur()
    {
        var w = await SetupAsync();
        var seen = await w.See("ayse");
        // Görevi olmayan yönetici, eğitmen, bütün şubelere bakan, ayrılan ve başka şubedeki satır almaz.
        Assert.Equal(["ayse", "mehmet", "yeni"], seen.People.Select(p => p.FullName));
        Assert.All(seen.People, p => Assert.True(p.Resident));

        await w.Shift("egitmen", 0);
        await w.Shift("ayrilan", 1);
        await w.Shift("baskaSube", 2);
        seen = await w.See("ayse");
        Assert.Equal(["ayrilan", "baskaSube", "egitmen"], seen.People.Where(p => !p.Resident).Select(p => p.FullName));
        Assert.Equal(["Barista", "Kasa"], seen.Positions.Select(p => p.Name)); // kullanılmayan görev gelmez
    }

    [Fact]
    public async Task Baska_Subenin_Cizelgesi_Ve_Tedarikciye_Kapali()
    {
        var w = await SetupAsync();
        await w.Shift("baskaSube", 0, branch: w.B);

        Assert.Empty((await w.See("ayse")).Shifts);
        await Assert.ThrowsAsync<ForbiddenAccessException>(() => w.See("ayse", w.B));
        await Assert.ThrowsAsync<ForbiddenAccessException>(() => w.See("tedarikci"));
        Assert.Single((await w.See("egitmen", w.B)).Shifts); // iki şubede de çalışan ikisini de görür
        Assert.Single((await w.See("sahip", w.B)).Shifts);
    }

    [Fact]
    public void Yanit_Ucret_Eposta_Izin_Tasimaz()
        => Assert.Equal(["Id", "FullName", "PositionId", "Resident", "Id", "Name", "ColorCode"],
            new[] { typeof(TeamMemberDto), typeof(TeamPositionDto) }.SelectMany(t => t.GetProperties().Select(p => p.Name)));

    [Fact]
    public void Aralik_Bir_Ayi_Gecemez()
    {
        var v = new TeamScheduleValidator();
        Assert.True(v.Validate(new TeamScheduleQuery(Guid.NewGuid(), Monday, Monday.AddDays(7))).IsValid);
        Assert.False(v.Validate(new TeamScheduleQuery(Guid.NewGuid(), Monday, Monday.AddDays(60))).IsValid);
        Assert.False(v.Validate(new TeamScheduleQuery(Guid.NewGuid(), Monday, Monday)).IsValid);
        Assert.False(v.Validate(new TeamScheduleQuery(Guid.Empty, Monday, Monday.AddDays(7))).IsValid);
    }
}
