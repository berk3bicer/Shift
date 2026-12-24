using Shift.Application.Features.ChecklistRuns.Start;
using Shift.Application.Features.ChecklistRuns.Logbook;
using Shift.Application.Features.ChecklistRuns.Correct;
using Shift.Application.Features.ChecklistRuns.Check;
using Shift.Application.Features.ChecklistRuns.Get;
using Shift.Application.Features.ChecklistRuns.List;
using Shift.Application.Features.Checklists.Delete;
using Shift.Application.Features.Checklists.Update;
using Shift.Application.Features.Checklists.Create;
using Shift.Application.Features.Shifts.Delete;
using Shift.Application.Features.ShiftCover;
using Shift.Application.Features.ScheduleTemplates;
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
using Shift.Application.Features.TimeClocks.Decide;
using Shift.Application.Features.TimeClocks.List;
using Shift.Application.Features.TimeClocks.Screens;
using Shift.Application.Features.Pulse;
using Shift.Application.Features.ShiftNotes.Create;
using Shift.Application.Features.ShiftNotes.Delete;
using Shift.Application.Features.ShiftNotes.List;
using Shift.Application.Features.ShiftNotes.Read;
using Shift.Application.Features.ShiftNotes.Resolve;
using Shift.Application.Features.ShiftNotes.Subjects;
using Shift.Application.Features.ShiftNotes.Summary;
using Shift.Application.Features.Tasks.Create;
using Shift.Application.Features.Tasks.Delete;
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
                var u = new User { FullName = name, Email = $"{name}-{Guid.NewGuid():N}@x.com", PasswordHash = "x", IsActive = true, PositionId = position.Id };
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
            .Send(new RegisterCommand("Yeni Kafe", 0, "Sahip", mail, "uzun-sifre", KvkkText.Version, TermsAccepted: true));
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
            .Select(_ => (w.Staff[0], (IRequest<ClockInResult>)new ClockInCommand(w.Branch, ClockMethod.Request))));

        Assert.Equal(1, ok);
        Assert.All(errors, e => Assert.Contains("Zaten açık bir giriş", e.Message));
        Assert.Equal(1, await AsAsync(w.Tenant, null, sp => sp.GetRequiredService<ShiftDbContext>().TimeClocks.CountAsync()));
    }

    // Cihaz oturumsuzdur: kod sorgusu işletme bağlamı olmadan, gerçek istek hattından geçer.
    [PostgresFact]
    public async Task Sube_Ekrani_Oturumsuz_Kod_Alir_Personel_Okutup_Girer_Reddedilen_Giris_Yenisini_Engellemez()
    {
        var w = await SeedAsync();
        var other = await SeedAsync();
        Task<T> Send<T>(Guid? user, IRequest<T> r) => AsAsync(w.Tenant, user, sp => sp.GetRequiredService<IMediator>().Send(r));
        async Task<ClockScreenCode> Code(string token)
        {
            await using var scope = _pg.Services.CreateAsyncScope();
            return await scope.ServiceProvider.GetRequiredService<IMediator>().Send(new ClockScreenCodeQuery(token));
        }
        var screen = await Send(w.Owner, new CreateClockScreenCommand(w.Branch, "Tablet"));
        var code = await Code(screen.Token);
        Assert.Equal((w.Branch, "Şube"), (code.BranchId, code.BranchName));
        await Assert.ThrowsAsync<UnauthorizedAccessException>(() => Code("yok"));
        Assert.Empty(await AsAsync(other.Tenant, other.Owner, sp => sp.GetRequiredService<ShiftDbContext>().ClockScreens.ToListAsync()));

        await Send(w.Staff[0], new ClockInCommand(w.Branch, ClockMethod.QR, code.Token));
        await Send(w.Staff[1], new ClockInCommand(w.Branch, ClockMethod.Request));
        var rows = await Send(w.Owner, new ListTimeClocksQuery(false, w.Branch, null, null));
        Assert.Equal(["Request", "Screen"], rows.Select(r => r.Method).Order());

        var pending = rows.Single(r => r.CheckInPending);
        await AsAsync(w.Tenant, w.Owner, async sp => { await sp.GetRequiredService<IMediator>().Send(new DecideClockRequestCommand(pending.Id, false, "Yoktu")); return 0; });
        await Send(w.Staff[1], new ClockInCommand(w.Branch, ClockMethod.QR, (await Code(screen.Token)).Token));
        Assert.Equal(2, (await Send(w.Owner, new ListTimeClocksQuery(false, w.Branch, null, null))).Count);
        Assert.Equal(3, (await Send(w.Owner, new ListTimeClocksQuery(false, w.Branch, null, null, WithRejected: true))).Count);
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
        Assert.All(errors, e => Assert.Contains("zaten bir vardiyası var", e.Message));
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

    // Aynı e-posta iki işletmede olamaz: giriş yalnız e-postayla yapılıyor.
    [PostgresFact]
    public async Task Ayni_Eposta_Ikinci_Isletmede_Acilamaz()
    {
        var (a, b) = (await SeedAsync(), await SeedAsync());
        var email = $"{Guid.NewGuid():N}@x.com";
        Task<int> Add(Guid tenant) => AsAsync(tenant, null, async sp =>
        {
            var db = sp.GetRequiredService<ShiftDbContext>();
            db.Users.Add(new User { FullName = "Ayşe", Email = email, PasswordHash = "x" });
            return await db.SaveChangesAsync();
        });
        await Add(a.Tenant);
        Assert.Equal(409, GlobalExceptionHandler.Describe(await Assert.ThrowsAsync<DbUpdateException>(() => Add(b.Tenant))).Status);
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

    // İki yönetici aynı şablonu aynı anda uygularsa hafta bir kez dolar; üzerine kaydetme ve
    // yayın hatırlatması da gerçek veritabanında çalışır.
    [PostgresFact]
    public async Task Sablon_Ayni_Anda_Iki_Kez_Uygulansa_Da_Hafta_Bir_Kez_Dolar()
    {
        var w = await SeedAsync();
        var monday = new DateTime(2027, 4, 5, 0, 0, 0, DateTimeKind.Utc);
        ShiftEntity New(Guid? user, int day, ShiftStatus status = ShiftStatus.Published) => new()
        {
            BranchId = w.Branch, PositionId = w.Position, UserId = user, Status = status,
            StartTime = monday.AddDays(day).AddHours(20), EndTime = monday.AddDays(day).AddHours(29)
        };
        await AsAsync(w.Tenant, null, async sp =>
        {
            var db = sp.GetRequiredService<ShiftDbContext>();
            db.Shifts.AddRange(New(w.Staff[0], 0), New(w.Staff[1], 6), New(null, 2), New(null, 2));
            return await db.SaveChangesAsync();
        });
        Task<T> Send<T>(IRequest<T> r) => AsAsync(w.Tenant, w.Owner, sp => sp.GetRequiredService<IMediator>().Send(r));
        var id = await Send(new SaveScheduleTemplateCommand(w.Branch, new(2027, 4, 5), "Hafta"));
        Assert.Equal(id, await Send(new SaveScheduleTemplateCommand(w.Branch, new(2027, 4, 5), "Hafta", id)));
        Assert.Equal((4, 36m), (await Send(new ListScheduleTemplatesQuery(w.Branch))).Select(t => (t.ShiftCount, t.Hours)).Single());

        var apply = new ApplyScheduleTemplateCommand(id, new(2027, 4, 12));
        var (ok, errors) = await RaceAsync(w, Enumerable.Repeat((w.Owner, (IRequest<FillResult>)apply), 4));
        Assert.Empty(errors);
        Assert.Equal(4, ok);
        var filled = await AsAsync(w.Tenant, null, sp => sp.GetRequiredService<ShiftDbContext>().Shifts
            .CountAsync(s => s.StartTime >= monday.AddDays(7)));
        Assert.Equal(4, filled);

        var friday = monday.AddDays(4).AddHours(12);
        async Task<int> Sweep() => await AsAsync(w.Tenant, null, async sp =>
        {
            var db = sp.GetRequiredService<ShiftDbContext>();
            await ReminderSweep.RunAsync(db, friday, default);
            return await db.Notifications.CountAsync(n => n.Type == NotificationType.PublishReminder);
        });
        Assert.Equal(1, await Sweep());
        Assert.Equal(1, await Sweep());
    }

    [PostgresFact]
    public async Task Yerine_Aranan_Vardiyayi_Ayni_Anda_Kabul_Edenlerden_Yalniz_Biri_Alir()
    {
        var w = await SeedAsync();
        var start = DateTime.SpecifyKind(BusinessTime.Now().Date.AddDays(10).AddHours(9), DateTimeKind.Utc);
        var shiftId = await AsAsync(w.Tenant, null, async sp =>
        {
            var db = sp.GetRequiredService<ShiftDbContext>();
            var s = new ShiftEntity
            {
                BranchId = w.Branch, PositionId = w.Position, UserId = w.Staff[0], Status = ShiftStatus.Published,
                StartTime = start, EndTime = start.AddHours(8)
            };
            db.Shifts.Add(s);
            await db.SaveChangesAsync();
            return s.Id;
        });
        Task<T> Send<T>(Guid user, IRequest<T> r) => AsAsync(w.Tenant, user, sp => sp.GetRequiredService<IMediator>().Send(r));
        var others = w.Staff.Skip(1).ToList();
        var list = await Send(w.Owner, new ShiftCoverQuery(shiftId));
        Assert.All(others, id => Assert.Contains(list.Candidates, c => c.UserId == id && c.CanAsk));
        Assert.Equal(others.Count, await Send(w.Owner, new AskCoverCommand(shiftId, others, "Acil")));

        // Teklifler yarıştan önce okunur: biri vardiyayı alınca ötekilerin listesi boşalır.
        var offers = await Task.WhenAll(others.Select(async id => (User: id, Offer: (await Send(id, new MyCoverOffersQuery())).Single())));
        Assert.All(offers, o => Assert.Equal("Acil", o.Offer.Note));
        var results = await Task.WhenAll(offers.Select(async o =>
        {
            try
            {
                await AsAsync(w.Tenant, o.User, async sp => { await sp.GetRequiredService<IMediator>().Send(new RespondCoverCommand(o.Offer.Id, true)); return 0; });
                return true;
            }
            catch (InvalidOperationException) { return false; }
        }));
        Assert.Equal(1, results.Count(x => x));
        var owner = await AsAsync(w.Tenant, null, sp => sp.GetRequiredService<ShiftDbContext>().Shifts.Where(s => s.Id == shiftId).Select(s => s.UserId).SingleAsync());
        Assert.Contains(owner!.Value, others);
        Assert.Empty(await Send(w.Owner, new OpenCoversQuery(w.Branch)));
        // Vardiya silinince talep de gider (cascade).
        await AsAsync(w.Tenant, w.Owner, async sp => { await sp.GetRequiredService<IMediator>().Send(new DeleteShiftCommand(shiftId)); return 0; });
        Assert.Equal(0, await AsAsync(w.Tenant, null, sp => sp.GetRequiredService<ShiftDbContext>().CoverOffers.CountAsync()));
    }

    [PostgresFact]
    public async Task Tekrarlayan_Liste_Gercek_Veritabaninda_Acilir_Yenilenir_Ve_Birden_Fazla_Taramada_Tek_Kalir()
    {
        var w = await SeedAsync();
        Task<T> Send<T>(Guid user, IRequest<T> r) => AsAsync(w.Tenant, user, sp => sp.GetRequiredService<IMediator>().Send(r));
        var now = DateTime.SpecifyKind(BusinessTime.Now().Date.AddHours(9), DateTimeKind.Utc);
        await AsAsync(w.Tenant, null, async sp =>
        {
            var db = sp.GetRequiredService<ShiftDbContext>();
            db.Shifts.Add(new ShiftEntity
            {
                BranchId = w.Branch, PositionId = w.Position, UserId = w.Staff[0], Status = ShiftStatus.Published,
                StartTime = now, EndTime = now.AddHours(8)
            });
            return await db.SaveChangesAsync();
        });
        var id = (await Send(w.Owner, new CreateChecklistCommand(ChecklistType.Opening, "Açılış",
            [new("Işıklar"), new("Kasa", ChecklistItemKind.Number, "TL")], 127, w.Branch, w.Position))).ChecklistId;

        // İki sunucu aynı anda tararsa benzersizlik kuralı tek tur bırakır, tarama düşmez.
        await Task.WhenAll(Enumerable.Range(0, 4).Select(_ => AsAsync(w.Tenant, null, sp =>
            ReminderSweep.RunAsync(sp.GetRequiredService<ShiftDbContext>(), now, default))));
        var run = (await Send(w.Staff[0], new ListChecklistRunsQuery(w.Branch, null, null, null))).Single();
        Assert.Equal((id, 2, now.AddHours(1)), (run.ChecklistId, run.TotalCount, run.DueAt!.Value));

        await Send(w.Owner, new UpdateChecklistCommand(id, ChecklistType.Opening, "Açılış", [new("Bir"), new("İki"), new("Üç")], 127, w.Branch));
        var dto = (await Send(w.Staff[0], new GetChecklistRunQuery(run.Id)))!;
        Assert.Equal(["Bir", "İki", "Üç"], dto.Items.Select(i => i.Text));
        await Task.WhenAll(dto.Items.Select(i => Send(w.Staff[0], new CheckChecklistItemCommand(run.Id, i.Id, true, null))));
        Assert.NotNull((await Send(w.Staff[0], new GetChecklistRunQuery(run.Id)))!.CompletedAt);
        await Send(w.Owner, new DeleteChecklistCommand(id));
        Assert.Single(await Send(w.Owner, new ListChecklistRunsQuery(w.Branch, null, null, null)));   // geçmiş durur
    }

    [PostgresFact]
    public async Task Olcumler_Gercek_Veritabaninda_Kaybolmaz_Ve_Listeyle_Silinmez()
    {
        var w = await SeedAsync();
        Task<T> Send<T>(Guid user, IRequest<T> r) => AsAsync(w.Tenant, user, sp => sp.GetRequiredService<IMediator>().Send(r));
        var today = DateOnly.FromDateTime(BusinessTime.Now());
        var id = (await Send(w.Owner, new CreateChecklistCommand(ChecklistType.Opening, "Sıcaklık",
            [new("Süt dolabı", ChecklistItemKind.Number, "°C", 0.5m, 5.25m)], InLogbook: true))).ChecklistId;
        var run = await Send(w.Staff[0], new StartChecklistRunCommand(id, w.Branch, null));
        var item = (await Send(w.Staff[0], new GetChecklistRunQuery(run.RunId)))!.Items.Single();
        await Task.WhenAll(Enumerable.Range(6, 4).Select(v => Send(w.Staff[0], new CheckChecklistItemCommand(run.RunId, item.Id, true, null, v))));
        await Send(w.Staff[0], new CorrectReadingCommand(run.RunId, item.Id, "Kapı kapatıldı"));
        await Send(w.Staff[0], new CheckChecklistItemCommand(run.RunId, item.Id, false, null));
        await Send(w.Owner, new UpdateChecklistCommand(id, ChecklistType.Opening, "Yeni", [new("x")]));
        await Send(w.Owner, new DeleteChecklistCommand(id));

        var row = (await Send(w.Owner, new LogbookQuery(w.Branch, today, today))).Runs.Single().Items.Single();
        Assert.Equal((0.5m, 5.25m, 4), (row.Min, row.Max, row.Readings.Count));
        Assert.Equal("Kapı kapatıldı", row.Readings[^1].Correction);
        Assert.Equal(1, await AsAsync(w.Tenant, null, sp => sp.GetRequiredService<ShiftDbContext>().Notifications
            .Where(n => n.Type == NotificationType.LimitExceeded && n.UserId == w.Owner).CountAsync()));   // dört ölçüm, tek haber
        var summary = (await Send(w.Owner, new ListChecklistRunsQuery(w.Branch, null, today, today))).Single();
        Assert.Equal(0, summary.OutCount);
    }

    [PostgresFact]
    public async Task Vardiya_Defteri_Gercek_Veritabaninda_Okunur_Gorevle_Baglanir_Ve_Silinir()
    {
        var w = await SeedAsync();
        Task<T> Send<T>(Guid user, IRequest<T> r) => AsAsync(w.Tenant, user, sp => sp.GetRequiredService<IMediator>().Send(r));
        var id = (await Send(w.Staff[0], new CreateShiftNoteCommand(w.Branch, null, null, NoteCategory.Supply, "Yulaf Sütü"))).NoteId;

        // Çift dokunuş: okundu tek satır, görev tek kayıt.
        await Task.WhenAll(Enumerable.Range(0, 4).Select(_ => Send(w.Staff[1], new ReadShiftNotesCommand(w.Branch, [id]))));
        var opened = await Task.WhenAll(Enumerable.Range(0, 4).Select(async _ =>
        {
            try { await Send(w.Owner, new CreateTaskCommand(w.Branch, "Sipariş", null, null, TaskPriority.Medium, TaskCategory.Supply, null, null, id)); return 1; }
            catch (InvalidOperationException) { return 0; }
        }));
        Assert.Equal(1, opened.Sum());
        var note = (await Send(w.Owner, new ListShiftNotesQuery(w.Branch, null, null, Search: "yulaf sutu", OpenOnly: true))).Single();
        Assert.Single(note.Readers);
        Assert.True((await Send(w.Owner, new NoteSubjectsQuery(w.Branch, NoteCategory.Supply))).Single().IsOpen);

        await Send(w.Owner, new DeleteTaskCommand(note.Task!.Id));   // görev silinince not durur
        Assert.Null((await Send(w.Owner, new ListShiftNotesQuery(w.Branch, null, null))).Single().Task);
        await Send(w.Staff[0], new ResolveShiftNoteCommand(id, true));
        Assert.Empty(await Send(w.Owner, new ListShiftNotesQuery(w.Branch, null, null, OpenOnly: true)));
        await Send(w.Owner, new DaySummaryQuery(w.Branch, DateOnly.FromDateTime(BusinessTime.Now())));
        await Send(w.Staff[0], new DeleteShiftNoteCommand(id, false));
        Assert.Equal(0, await AsAsync(w.Tenant, null, sp => sp.GetRequiredService<ShiftDbContext>().ShiftNoteReads.CountAsync()));
    }

    // İzinler tek sayıda tutulur: "bu işe kim bakıyor" sorgusu gerçek SQL'e çevrilebilmeli.
    [PostgresFact]
    public async Task Ozel_Rol_Gercek_Veritabaninda_Calisir_Ve_Bildirim_Alir()
    {
        var w = await SeedAsync();
        Task<T> Send<T>(Guid user, IRequest<T> r) => AsAsync(w.Tenant, user, sp => sp.GetRequiredService<IMediator>().Send(r));
        var (chief, worker) = (w.Staff[0], w.Staff[1]);
        var role = await Send(w.Owner, new Shift.Application.Features.Roles.SaveRoleCommand(null, "Şef", Permission.TimeOff));
        await AsAsync(w.Tenant, w.Owner, async sp =>
        {
            await sp.GetRequiredService<IMediator>().Send(new Shift.Application.Features.Staff.UpdateAccess.UpdateStaffAccessCommand(chief, RoleType.Custom, [w.Branch], CustomRoleId: role));
            return 0;
        });
        await Send(worker, new Shift.Application.Features.TimeOff.Create.CreateTimeOffCommand(new(2027, 5, 3), new(2027, 5, 4), default, null));
        Assert.Equal(1, await AsAsync(w.Tenant, null, sp => sp.GetRequiredService<ShiftDbContext>().Notifications
            .CountAsync(n => n.UserId == chief && n.Type == NotificationType.TimeOffRequested)));
        Assert.Equal(worker, (await Send(chief, new Shift.Application.Features.TimeOff.Pending.PendingTimeOffQuery())).Single().UserId);
        var team = await Send(chief, new Shift.Application.Features.Staff.List.ListStaffQuery());
        Assert.Equal((true, "Şef"), (team.Single(s => s.Id == worker).CanDecide, team.Single(s => s.Id == chief).CustomRoleName));
        await Assert.ThrowsAsync<ForbiddenAccessException>(() => Send(chief, new Shift.Application.Features.Roles.ListRolesQuery()));
    }

    [PostgresFact]
    public async Task Vardiya_Nabzi_Gercek_Veritabaninda_Tek_Cevap_Tutar_Ve_Haftaya_Yansir()
    {
        var w = await SeedAsync();
        Task<T> Send<T>(Guid user, IRequest<T> r) => AsAsync(w.Tenant, user, sp => sp.GetRequiredService<IMediator>().Send(r));
        Task<bool> Do(Guid user, IRequest r) => AsAsync(w.Tenant, user, async sp => { await sp.GetRequiredService<IMediator>().Send(r); return true; });
        var now = BusinessTime.Now();
        var clock = await AsAsync(w.Tenant, null, async sp =>
        {
            var db = sp.GetRequiredService<ShiftDbContext>();
            var c = new TimeClock { UserId = w.Staff[0], BranchId = w.Branch, CheckInTime = now.AddHours(-8), CheckOutTime = now.AddMinutes(-1), Method = ClockMethod.QR };
            db.Add(c);
            await db.SaveChangesAsync();
            return c.Id;
        });
        var day = (await Send(w.Staff[0], new MyPulseQuery()))!.WorkDate;

        // Çift dokunuş: tek cevap, tek teşekkür.
        await Task.WhenAll(Enumerable.Range(0, 4).Select(i => Do(w.Staff[0], new SavePulseCommand(clock, 2, "Yetişemedik"))));
        await Task.WhenAll(Enumerable.Range(0, 4).Select(i => Do(w.Owner, new SayThanksCommand(w.Branch, w.Staff[0], day, "Eline sağlık"))));

        var week = await Send(w.Owner, new PulseWeekQuery(w.Branch, day));
        Assert.Equal((2d, 1), (week.Average, week.ShiftCount));
        Assert.Equal("Yetişemedik", Assert.Single(week.Answers).Comment);
        Assert.NotNull(week.Days.Single().Reason);
        Assert.NotNull(week.Team.Single(t => t.UserId == w.Staff[0]).LastThankedAt);
        Assert.Single(await Send(w.Staff[0], new MyThanksQuery()));
        await AsAsync(w.Tenant, null, sp => ReminderSweep.RunAsync(sp.GetRequiredService<ShiftDbContext>(), new DateTime(2026, 6, 5, 16, 0, 0, DateTimeKind.Utc), default));

        await Do(w.Staff[0], new DeletePulseCommand(clock));
        Assert.Empty((await Send(w.Owner, new PulseWeekQuery(w.Branch, day))).Answers);
    }
}
