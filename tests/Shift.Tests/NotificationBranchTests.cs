using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Shift.Application.Common;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;
using Shift.Application.Features.Notifications.List;
using Shift.Application.Features.Notifications.MarkRead;
using Shift.Application.Features.TimeClocks.ClockIn;
using Shift.Application.Features.TimeOff.Create;
using Shift.Domain.Entities;
using Shift.Infrastructure.Background;
using Shift.Infrastructure.Persistence;
using Shift.Infrastructure.Push;
using WebPush;
using ShiftEntity = Shift.Domain.Entities.Shift;

namespace Shift.Tests;

// Bildirim, olayın geçtiği şubeyi taşır; alıcıya yalnız birden çok şubesi varsa ve o şubeyi açabiliyorsa söylenir.
public class NotificationBranchTests
{
    private readonly Guid _t = Guid.NewGuid();
    private readonly string _name = Guid.NewGuid().ToString();
    private readonly ShiftDbContext _db;
    private readonly Dictionary<string, Guid> _id = new();
    private readonly Dictionary<string, Branch> _branch = new();

    public NotificationBranchTests()
    {
        _db = new ShiftDbContext(new DbContextOptionsBuilder<ShiftDbContext>().UseInMemoryDatabase(_name).Options,
            new FakeTenantProvider { CurrentTenantId = _t });
        _db.Add(new Tenant { Id = _t, Name = "Kafe" });
        AddBranch("Moda");
        AddUser("sahip", RoleType.Owner);
        AddUser("mudur", RoleType.Manager, "Moda");
        AddUser("elif", RoleType.Staff, "Moda");
        _db.SaveChanges();
    }

    private void AddBranch(string name) => _db.Add(_branch[name] = new Branch { TenantId = _t, Name = name });

    private void AddUser(string name, RoleType type, params string[] branches)
    {
        var role = new Role { Type = type, Name = name };
        var u = new User { TenantId = _t, FullName = name, Email = name + "@x.com", PasswordHash = "x", IsActive = true };
        _db.AddRange(role, u, new UserRole { TenantId = _t, UserId = u.Id, Role = role });
        foreach (var b in branches) Join(u.Id, b);
        _id[name] = u.Id;
    }

    private void Join(Guid user, string branch) => _db.Add(new UserBranch { TenantId = _t, UserId = user, BranchId = _branch[branch].Id });

    private Notification Tell(string who, Guid? branch, string message = "x")
    {
        var n = new Notification { TenantId = _t, UserId = _id[who], Type = NotificationType.ClockRequested, Message = message, BranchId = branch };
        _db.Add(n);
        return n;
    }

    private FakeCurrentUserProvider As(string who) => new() { CurrentUserId = _id[who] };
    private Task<IReadOnlyList<NotificationListItem>> Inbox(string who) => new ListNotificationsHandler(_db, As(who)).Handle(new(), default);
    private async Task<Guid?> Tap(string who, Notification n) => (await new MarkNotificationReadHandler(_db, As(who)).Handle(new(n.Id), default)).BranchId;

    [Fact]
    public async Task Cok_Subeli_Alici_Subeyi_Ve_Adini_Gorur()
    {
        AddBranch("Kadıköy");
        var n = Tell("sahip", _branch["Moda"].Id, "elif geç çıktı.");
        await _db.SaveChangesAsync();

        var item = Assert.Single(await Inbox("sahip"));
        Assert.Equal((_branch["Moda"].Id, "Moda"), (item.BranchId, item.BranchName));
        Assert.Equal(_branch["Moda"].Id, await Tap("sahip", n));
        Assert.True(n.IsRead);
    }

    [Fact]
    public async Task Metin_Subeyi_Soyluyorsa_Ad_Tekrarlanmaz_Sube_Yine_Secilir()
    {
        AddBranch("Kadıköy");
        Tell("sahip", _branch["Moda"].Id, "Moda: Kapanış bitmedi, 2 madde açık kaldı.");
        await _db.SaveChangesAsync();

        var item = Assert.Single(await Inbox("sahip"));
        Assert.Equal((_branch["Moda"].Id, (string?)null), (item.BranchId, item.BranchName));
    }

    [Fact]
    public async Task Tek_Subeli_Isletmede_Sube_Soylenmez()
    {
        var n = Tell("sahip", _branch["Moda"].Id);
        await _db.SaveChangesAsync();

        var item = Assert.Single(await Inbox("sahip"));
        Assert.Equal(((Guid?)null, (string?)null), (item.BranchId, item.BranchName));
        Assert.Null(await Tap("sahip", n));
    }

    [Fact]
    public async Task Subesi_Olmayan_Eski_Bildirim_Oldugu_Gibi_Acilir()
    {
        AddBranch("Kadıköy");
        var n = Tell("sahip", null);
        await _db.SaveChangesAsync();

        var item = Assert.Single(await Inbox("sahip"));
        Assert.Equal(((Guid?)null, (string?)null), (item.BranchId, item.BranchName));
        Assert.Null(await Tap("sahip", n));
    }

    [Fact]
    public async Task Yetkisi_Olmayan_Sube_Yok_Sayilir()
    {
        AddBranch("Kadıköy");
        AddBranch("Beşiktaş");
        Join(_id["mudur"], "Kadıköy");
        // Kayıt, bağlamın işletmesiyle damgalanır; yabancı şube için ayrı bağlam gerekir.
        var stranger = Guid.NewGuid();
        var foreign = new Branch { TenantId = stranger, Name = "Başka işletme" };
        await using (var theirs = new ShiftDbContext(new DbContextOptionsBuilder<ShiftDbContext>().UseInMemoryDatabase(_name).Options,
            new FakeTenantProvider { CurrentTenantId = stranger }))
        {
            theirs.Add(foreign);
            await theirs.SaveChangesAsync();
        }
        var closed = Tell("mudur", _branch["Beşiktaş"].Id); // sonradan alındığı şube
        var open = Tell("mudur", _branch["Kadıköy"].Id);
        var other = Tell("sahip", foreign.Id);
        await _db.SaveChangesAsync();

        Assert.Equal(new[] { "Kadıköy" }, (await Inbox("mudur")).Where(n => n.BranchId != null).Select(n => n.BranchName));
        Assert.Null(await Tap("mudur", closed));
        Assert.Equal(_branch["Kadıköy"].Id, await Tap("mudur", open));
        Assert.Null(Assert.Single(await Inbox("sahip")).BranchName);
        Assert.Null(await Tap("sahip", other));
    }

    [Fact]
    public async Task Giris_Bildirimi_Subesini_Tasir_Izin_Talebi_Tasimaz()
    {
        AddBranch("Kadıköy");
        Join(_id["elif"], "Kadıköy");
        await _db.SaveChangesAsync();

        await new ClockInHandler(_db, As("elif"), new FakeClockQrService()).Handle(new(_branch["Kadıköy"].Id, ClockMethod.Request, null, "Ekran kapalı"), default);
        var day = DateOnly.FromDateTime(BusinessTime.Now()).AddDays(10);
        await new CreateTimeOffHandler(_db, As("elif")).Handle(new CreateTimeOffCommand(day, day, TimeOffType.Excuse, null), default);

        var sent = await _db.Notifications.ToListAsync();
        Assert.All(sent.Where(n => n.Type == NotificationType.ClockRequested), n => Assert.Equal(_branch["Kadıköy"].Id, n.BranchId));
        Assert.Contains(sent, n => n.Type == NotificationType.ClockRequested && n.UserId == _id["sahip"]);
        Assert.Contains(sent, n => n.Type == NotificationType.TimeOffRequested);
        Assert.All(sent.Where(n => n.Type == NotificationType.TimeOffRequested), n => Assert.Null(n.BranchId));
    }

    [Fact]
    public async Task Otomatik_Hatirlatmalar_Subesini_Tasir()
    {
        var now = new DateTime(2026, 6, 1, 12, 0, 0, DateTimeKind.Utc);
        ShiftEntity Plan(DateTime start) => new() { TenantId = _t, BranchId = _branch["Moda"].Id, PositionId = Guid.NewGuid(), UserId = _id["elif"], StartTime = start, EndTime = now.AddHours(8), Status = ShiftStatus.Published };
        var type = new DocumentType { TenantId = _t, Name = "Hijyen" };
        _db.AddRange(Plan(now.AddMinutes(45)), Plan(now.AddMinutes(-20)), type,
            new StaffDocument { TenantId = _t, UserId = _id["elif"], Type = type, ExpiresOn = DateOnly.FromDateTime(now).AddDays(5) });
        await _db.SaveChangesAsync();

        await ReminderSweep.RunAsync(_db, now, default);
        var sent = await _db.Notifications.ToListAsync();
        Assert.Superset(new HashSet<NotificationType> { NotificationType.ShiftReminder, NotificationType.NoShow, NotificationType.DocumentExpiring },
            sent.Select(n => n.Type).ToHashSet());
        Assert.All(sent, n => Assert.Equal(_branch["Moda"].Id, n.BranchId));
    }

    [Theory]
    [InlineData(true, "elif geç çıktı.", "Moda · elif geç çıktı.")]
    [InlineData(true, "Moda: Kapanış bitmedi.", "Moda: Kapanış bitmedi.")]
    [InlineData(false, "elif geç çıktı.", "elif geç çıktı.")]
    public async Task Telefon_Bildirimi_Cok_Subeli_Aliciya_Subeyi_Yazar(bool second, string message, string expected)
    {
        if (second) AddBranch("Kadıköy");
        _db.Add(new Shift.Domain.Entities.PushSubscription { TenantId = _t, UserId = _id["sahip"], Endpoint = "https://push.example/1", P256dh = "p", Auth = "a" });
        await _db.SaveChangesAsync();

        // Gönderici oturumsuz çalışır: işletme filtresi hiçbir şey göstermez.
        var keys = VapidHelper.GenerateVapidKeys();
        var services = new ServiceCollection();
        services.AddSingleton<ITenantProvider>(new FakeTenantProvider { CurrentTenantId = Guid.Empty });
        services.AddDbContext<ShiftDbContext>(o => o.UseInMemoryDatabase(_name));
        var push = new PushDispatcher(services.BuildServiceProvider().GetRequiredService<IServiceScopeFactory>(),
            new VapidKeys(new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?> { ["Push:PublicKey"] = keys.PublicKey, ["Push:PrivateKey"] = keys.PrivateKey }).Build()),
            new AppUrlOptions("https://panel.example/"));
        string? payload = null;
        push.Sender = (_, p, _, _) => { payload = p; return Task.CompletedTask; };

        await push.DispatchAsync(new PushJob(_id["sahip"], NotificationType.LateLeft, message, Guid.NewGuid(), _branch["Moda"].Id), default);
        using var doc = System.Text.Json.JsonDocument.Parse(payload!);
        Assert.Equal(expected, doc.RootElement.GetProperty("notification").GetProperty("body").GetString());
    }
}
