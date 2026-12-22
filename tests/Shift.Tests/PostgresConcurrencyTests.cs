using MediatR;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Npgsql;
using Shift.API.Middleware;
using Shift.Application;
using Shift.Application.Common;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Exceptions;
using Shift.Application.Common.Services;
using Shift.Application.Features.Admin;
using Shift.Application.Features.Auth.Register;
using Shift.Application.Features.Feedbacks;
using Shift.Application.Features.Branches.Create;
using Shift.Application.Features.Branches.List;
using Shift.Application.Features.Subscription;
using Shift.Application.Features.ShiftPool;
using Shift.Application.Features.ShiftPool.Take;
using Shift.Application.Features.Shifts.Create;
using Shift.Application.Features.TimeClocks.ClockIn;
using Shift.Domain.Entities;
using Shift.Infrastructure;
using Shift.Infrastructure.Background;
using Shift.Infrastructure.MultiTenancy;
using Shift.Infrastructure.Persistence;
using Shift.Infrastructure.Push;
using ShiftEntity = Shift.Domain.Entities.Shift;

namespace Shift.Tests;

// Gerçek PostgreSQL isteyen testler: migration'lar, benzersiz indeks ve işletme kilidi bellek içi
// veritabanında denenemez. SHIFT_TEST_POSTGRES yoksa ATLANIR (çıktıda "Skipped" görünür); CI'da hep çalışır.
//   SHIFT_TEST_POSTGRES="Host=localhost;Username=berke" dotnet test
public sealed class PostgresFactAttribute : FactAttribute
{
    public const string Variable = "SHIFT_TEST_POSTGRES";

    public PostgresFactAttribute()
    {
        if (string.IsNullOrEmpty(Environment.GetEnvironmentVariable(Variable)))
            Skip = $"{Variable} tanımlı değil.";
    }
}

// Her çalıştırmada kendi geçici veritabanını kurar, bitince siler; başka veritabanına dokunmaz.
public sealed class PostgresFixture : IAsyncLifetime
{
    private string? _connection;
    public ServiceProvider Services { get; private set; } = null!;

    public async Task InitializeAsync()
    {
        var server = Environment.GetEnvironmentVariable(PostgresFactAttribute.Variable);
        if (string.IsNullOrEmpty(server)) return;
        _connection = new NpgsqlConnectionStringBuilder(server) { Database = $"shift_test_{Guid.NewGuid():N}" }.ConnectionString;

        var config = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
        {
            ["ConnectionStrings:DefaultConnection"] = _connection,
            ["Jwt:Key"] = new string('t', 40),
        }).Build();
        Services = new ServiceCollection()
            .AddSingleton<IConfiguration>(config)
            .AddLogging()
            .AddSingleton(new AppUrlOptions("http://localhost"))
            .AddInfrastructure(config)
            .AddApplication()
            .BuildServiceProvider();

        await using var scope = Services.CreateAsyncScope();
        await scope.ServiceProvider.GetRequiredService<ShiftDbContext>().Database.MigrateAsync();
    }

    public async Task DisposeAsync()
    {
        if (_connection is null) return;
        await using (var scope = Services.CreateAsyncScope())
            await scope.ServiceProvider.GetRequiredService<ShiftDbContext>().Database.EnsureDeletedAsync();
        await Services.DisposeAsync();
    }
}

public class PostgresConcurrencyTests : IClassFixture<PostgresFixture>
{
    private readonly PostgresFixture _pg;
    public PostgresConcurrencyTests(PostgresFixture pg) => _pg = pg;

    private sealed record World(Guid Tenant, Guid Branch, Guid Position, Guid Owner, Guid[] Staff);

    // Bir HTTP isteği gibi: kendi scope'u, kendi DbContext'i, kendi kimliği.
    private async Task<T> AsAsync<T>(Guid tenant, Guid? user, Func<IServiceProvider, Task<T>> work)
    {
        await using var scope = _pg.Services.CreateAsyncScope();
        scope.ServiceProvider.GetRequiredService<TenantProvider>().SetTenantId(tenant);
        if (user is { } u) scope.ServiceProvider.GetRequiredService<CurrentUserProvider>().SetUserId(u);
        return await work(scope.ServiceProvider);
    }

    private async Task<World> SeedAsync()
    {
        var tenant = new Tenant { Name = "Kafe" };
        return await AsAsync(tenant.Id, null, async sp =>
        {
            var db = sp.GetRequiredService<ShiftDbContext>();
            db.Tenants.Add(tenant);
            var branch = new Branch { Name = "Şube" };
            var position = new Position { Name = "Barista", HourlyRate = 100 };
            db.AddRange(branch, position);
            var roles = await db.Roles.ToDictionaryAsync(r => r.Type, r => r.Id);
            User Person(string name, RoleType role)
            {
                var u = new User { FullName = name, Email = $"{name}@x.com", PasswordHash = "x", IsActive = true, PositionId = position.Id };
                db.Users.Add(u);
                db.UserRoles.Add(new UserRole { UserId = u.Id, RoleId = roles[role] });
                db.UserBranches.Add(new UserBranch { UserId = u.Id, BranchId = branch.Id });
                return u;
            }
            var owner = Person("sahip", RoleType.Owner);
            var staff = Enumerable.Range(1, 6).Select(i => Person($"personel{i}", RoleType.Staff).Id).ToArray();
            await db.SaveChangesAsync();
            return new World(tenant.Id, branch.Id, position.Id, owner.Id, staff);
        });
    }

    // Aynı anda gönderir; (başarılı sayısı, hatalar) döner.
    private async Task<(int Ok, List<Exception> Errors)> RaceAsync<T>(World w, IEnumerable<(Guid User, IRequest<T> Request)> requests)
    {
        var results = await Task.WhenAll(requests.Select(r => Task.Run(async () =>
        {
            try { await AsAsync(w.Tenant, r.User, sp => sp.GetRequiredService<IMediator>().Send(r.Request)); return null; }
            catch (Exception ex) { return ex; }
        })));
        return (results.Count(e => e is null), results.OfType<Exception>().ToList());
    }

    private static DateTime Day(int hour) => new(2027, 4, 7, hour, 0, 0, DateTimeKind.Utc);

    [PostgresFact]
    public async Task Modelde_Migrationsiz_Degisiklik_Yok()
        => Assert.False(await AsAsync(Guid.NewGuid(), null, sp =>
            Task.FromResult(sp.GetRequiredService<ShiftDbContext>().Database.HasPendingModelChanges())));

    // Kayıttan ödemeye bütün yol, gerçek istek hattı ve gerçek veritabanıyla.
    [PostgresFact]
    public async Task Kayit_Deneme_Salt_Okunur_Odeme()
    {
        var mail = $"{Guid.NewGuid():N}@x.com";
        await using var anonymous = _pg.Services.CreateAsyncScope();
        var reg = await anonymous.ServiceProvider.GetRequiredService<IMediator>()
            .Send(new RegisterCommand("Yeni Kafe", 0, "Sahip", mail, "uzun-sifre"));
        Task<T> Send<T>(IRequest<T> r) => AsAsync(reg.TenantId, reg.UserId, sp => sp.GetRequiredService<IMediator>().Send(r));
        // Yönetim isteği ve arka plan işi: işletme bağlamı yok.
        async Task<T> NoTenant<T>(Func<IServiceProvider, Task<T>> f)
        {
            await using var scope = _pg.Services.CreateAsyncScope();
            return await f(scope.ServiceProvider);
        }
        Task<T> Admin<T>(Func<TenantAdminService, Task<T>> f) => NoTenant(sp => f(sp.GetRequiredService<TenantAdminService>()));
        async Task<AdminTenantDto> Row() => (await Admin(a => a.ListAsync(default))).Single(t => t.Id == reg.TenantId);

        await Send(new CreateBranchCommand("Merkez", null, null, null));
        var row = await Row();
        Assert.Equal((SubscriptionState.Trial, 30, mail, false, 1, 499m),
            (row.Status.State, row.Status.DaysLeft, row.OwnerEmail, row.OwnerVerified, row.Branches, row.Monthly));

        await Admin(async a => { await a.AddDaysAsync(reg.TenantId, -31, "deneme bitti", "k@x.com", default); return 0; });
        await Assert.ThrowsAsync<SubscriptionInactiveException>(() => Send(new CreateBranchCommand("İkinci", null, null, null)));
        Assert.Single(await Send(new ListBranchesQuery()));
        Assert.Equal(SubscriptionState.ReadOnly, (await Send(new GetSubscriptionQuery())).Status.State);

        await Admin(async a => { await a.MarkPaidAsync(reg.TenantId, 1, 499, null, "k@x.com", default); return 0; });
        await Send(new CreateBranchCommand("İkinci", null, null, null));
        Assert.Equal(SubscriptionState.Active, (await Row()).Status.State);
        Assert.Equal([SubscriptionEventType.Paid, SubscriptionEventType.TimeAdded],
            (await Admin(a => a.EventsAsync(reg.TenantId, default))).Select(e => e.Type));

        // Mesaj ve görüşme notu, gerçek sorgularla.
        await AsAsync(reg.TenantId, reg.UserId, async sp => { await sp.GetRequiredService<IMediator>().Send(new SendFeedbackCommand(FeedbackKind.Idea, "Koyu tema")); return 0; });
        await Admin(async a => { await a.AddNoteAsync(reg.TenantId, "Konuştuk", DateOnly.FromDateTime(BusinessTime.Now()), "k@x.com", default); return 0; });
        await Admin(async a => { await a.SetPhoneAsync(reg.TenantId, "0532 123 45 67", default); return 0; });
        row = await Row();
        Assert.Equal((new SetupProgress(false, true, false, false, false), "0532 123 45 67"), (row.Setup, row.OwnerPhone));
        Assert.Equal([AttentionReason.CallBack, AttentionReason.Message], row.Attention);
        var message = (await Admin(a => a.OpenMessagesAsync(default))).Single(m => m.TenantId == reg.TenantId);
        await Admin(async a => { await a.HandleMessageAsync(message.Id, default); return 0; });
        var history = await Admin(a => a.HistoryAsync(reg.TenantId, default));
        Assert.Equal((1, true), (history.Notes.Count, history.Messages.Single().HandledAt is not null));
        await NoTenant(sp => sp.GetRequiredService<SubscriptionReminders>().RunAsync(DateTime.UtcNow, default));
    }

    [PostgresFact]
    public async Task Ayni_Anda_Giris_Tek_Kayit_Olusturur()
    {
        var w = await SeedAsync();
        var (ok, errors) = await RaceAsync(w, Enumerable.Repeat(0, 6)
            .Select(_ => (w.Staff[0], (IRequest<ClockInResult>)new ClockInCommand(w.Branch, ClockMethod.Manual))));

        Assert.Equal(1, ok);
        Assert.All(errors, e => Assert.Contains("Zaten açık bir giriş", e.Message));
        Assert.Equal(1, await AsAsync(w.Tenant, null, sp => sp.GetRequiredService<ShiftDbContext>().TimeClocks.CountAsync()));
    }

    [PostgresFact]
    public async Task Ayni_Vardiyayi_Tek_Kisi_Alir_Ve_Push_Yalniz_Onaydan_Sonra()
    {
        var w = await SeedAsync();
        var shift = await AsAsync(w.Tenant, null, async sp =>
        {
            var db = sp.GetRequiredService<ShiftDbContext>();
            db.ShiftPoolSettings.Add(new ShiftPoolSettings { ApprovalMode = PoolApprovalMode.Open });
            var s = new ShiftEntity
            {
                BranchId = w.Branch, PositionId = w.Position, StartTime = Day(9), EndTime = Day(17), Status = ShiftStatus.Published
            };
            db.Shifts.Add(s);
            await db.SaveChangesAsync();
            return s;
        });

        var (ok, _) = await RaceAsync(w, w.Staff.Select(u =>
            (u, (IRequest<ShiftSwapDto>)new TakeShiftCommand(shift.Id))));

        Assert.Equal(1, ok);
        await AsAsync(w.Tenant, null, async sp =>
        {
            var db = sp.GetRequiredService<ShiftDbContext>();
            Assert.Equal(1, await db.ShiftSwaps.CountAsync());
            Assert.Equal((await db.ShiftSwaps.SingleAsync()).RequestedByUserId, (await db.Shifts.SingleAsync()).UserId);
            Assert.Equal(1, await db.Notifications.CountAsync(n => n.Type == NotificationType.ShiftTaken));
            return 0;
        });

        // İşlem onaylandı → sahibe giden bildirimin push işi kuyrukta.
        using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(5));
        await foreach (var job in _pg.Services.GetRequiredService<PushQueue>().ReadAllAsync(timeout.Token))
            if (job is { Type: NotificationType.ShiftTaken } && job.UserId == w.Owner) return;
    }

    [PostgresFact]
    public async Task Ayni_Kisiye_Ayni_Anda_Cakisan_Vardiya_Yazilamaz()
    {
        var w = await SeedAsync();
        var (ok, errors) = await RaceAsync(w, Enumerable.Range(8, 6).Select(h => (w.Owner,
            (IRequest<CreateShiftResult>)new CreateShiftCommand(w.Branch, w.Position, w.Staff[0], Day(h), Day(17), null))));

        Assert.Equal(1, ok);
        Assert.All(errors, e => Assert.Contains("çakışma", e.Message));
    }

    // Kilit atlansa bile (ör. elle SQL, başka araç) DB ikinci açık girişi reddeder; kullanıcı 409 görür.
    [PostgresFact]
    public async Task Ikinci_Acik_Girisi_Veritabani_Reddeder()
    {
        var w = await SeedAsync();
        var ex = await Assert.ThrowsAsync<DbUpdateException>(() => AsAsync(w.Tenant, null, async sp =>
        {
            var db = sp.GetRequiredService<ShiftDbContext>();
            for (var i = 0; i < 2; i++)
                db.TimeClocks.Add(new TimeClock { UserId = w.Staff[0], BranchId = w.Branch, CheckInTime = Day(9), Method = ClockMethod.QR });
            return await db.SaveChangesAsync();
        }));
        Assert.Equal(409, GlobalExceptionHandler.Describe(ex).Status);
    }

    [PostgresFact]
    public async Task Geri_Alinan_Islem_Hicbir_Sey_Birakmaz()
    {
        var w = await SeedAsync();
        await Assert.ThrowsAsync<InvalidOperationException>(() => AsAsync(w.Tenant, w.Owner, sp =>
            sp.GetRequiredService<ITenantLock>().RunAsync<int>(async () =>
            {
                var db = sp.GetRequiredService<ShiftDbContext>();
                db.Notifications.Add(new Notification { UserId = w.Owner, Type = NotificationType.NoShow, Message = "x" });
                await db.SaveChangesAsync();
                throw new InvalidOperationException("yarıda kaldı");
            }, CancellationToken.None)));
        Assert.Equal(0, await AsAsync(w.Tenant, null, sp => sp.GetRequiredService<ShiftDbContext>().Notifications.CountAsync()));
    }
}
