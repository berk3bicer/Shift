using MediatR;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;
using Shift.Application;
using Shift.Application.Common;
using Shift.Application.Common.Interfaces;
using Shift.Domain.Entities;
using Shift.Infrastructure.Persistence;
using Shift.Infrastructure.Storage;

namespace Shift.Tests;

// Gerçek istek hattı (yetki, abonelik, doğrulama, dosya temizliği) ve gerçek şifreli depo; veritabanı bellekte.
// İki şube; her istek HTTP'deki gibi kendi kapsamında çalışır.
internal sealed class FileWorld : IDisposable
{
    public Guid Tenant { get; } = Guid.NewGuid();
    public Guid OtherTenant { get; } = Guid.NewGuid();
    public Guid BranchA, BranchB, Bar, Kasa;
    // sahip; yonetici (hazır rol); yetkili (özel rol: belgeler+ekip, A); uzak (aynı rol, B); bos (izinsiz özel rol, A);
    // ayse (bar), can (A), bora (B); yabanci (başka işletmenin sahibi)
    public readonly Dictionary<string, Guid> Id = [];
    public string Folder { get; } = Path.Combine(Path.GetTempPath(), $"shift_belge_{Guid.NewGuid():N}");
    public ServiceProvider Services { get; }
    private readonly FakeCurrentUserProvider _current = new();
    private readonly FakeTenantProvider _tenant = new();

    private FileWorld()
    {
        var name = Guid.NewGuid().ToString();
        var services = new ServiceCollection().AddLogging().AddApplication();
        services.AddDbContext<ShiftDbContext>(o => o.UseInMemoryDatabase(name));
        services.AddScoped<IShiftDbContext>(sp => sp.GetRequiredService<ShiftDbContext>());
        services.AddSingleton<ITenantProvider>(_tenant).AddSingleton<ICurrentUserProvider>(_current);
        services.AddScoped<ITenantLock, TenantLock>();
        services.AddSingleton<IEmailSender>(new FakeEmailSender()).AddSingleton(new AppUrlOptions("http://x"));
        services.AddSingleton(Options.Create(new DocumentStorageOptions
            { BasePath = Folder, Key = Convert.ToBase64String(new byte[32]), MinFreeGb = 0 }));
        services.AddScoped<EncryptedDocumentStore>();
        services.AddScoped<IDocumentStore>(sp => sp.GetRequiredService<EncryptedDocumentStore>());
        Services = services.BuildServiceProvider();
    }

    public static async Task<FileWorld> CreateAsync()
    {
        var w = new FileWorld();
        await w.DbAsync(async db =>
        {
            var a = new Branch { TenantId = w.Tenant, Name = "A" };
            var b = new Branch { TenantId = w.Tenant, Name = "B" };
            var bar = new Position { TenantId = w.Tenant, Name = "Bar" };
            var kasa = new Position { TenantId = w.Tenant, Name = "Kasa" };
            (w.BranchA, w.BranchB, w.Bar, w.Kasa) = (a.Id, b.Id, bar.Id, kasa.Id);
            var roles = Enum.GetValues<RoleType>().ToDictionary(r => r, r => new Role { Type = r, Name = r.ToString() });
            var docs = new CustomRole { TenantId = w.Tenant, Name = "Evrak", Permissions = Permission.Documents | Permission.Team };
            var none = new CustomRole { TenantId = w.Tenant, Name = "Kasa şefi", Permissions = Permission.Tasks };
            db.AddRange(a, b, bar, kasa, docs, none,
                new Tenant { Id = w.Tenant, Name = "K", PaidUntil = DateTime.UtcNow.AddYears(1) },
                new Tenant { Id = w.OtherTenant, Name = "Başka", PaidUntil = DateTime.UtcNow.AddYears(1) });
            db.AddRange(roles.Values);
            void Person(string n, RoleType r, Branch? branch, Guid? position = null, CustomRole? custom = null, Guid? tenant = null)
            {
                var t = tenant ?? w.Tenant;
                var u = new User { TenantId = t, FullName = n, Email = n + "@x.com", PasswordHash = "x", IsActive = true, PositionId = position,
                    CustomRoleId = custom?.Id, EmailVerifiedAt = DateTime.UtcNow };
                db.AddRange(u, new UserRole { TenantId = t, UserId = u.Id, RoleId = roles[r].Id });
                if (branch is not null) db.Add(new UserBranch { TenantId = t, UserId = u.Id, BranchId = branch.Id });
                w.Id[n] = u.Id;
            }
            Person("sahip", RoleType.Owner, null);
            Person("yonetici", RoleType.Manager, a);
            Person("yetkili", RoleType.Custom, a, custom: docs);
            Person("uzak", RoleType.Custom, b, custom: docs);
            Person("bos", RoleType.Custom, a, custom: none);
            Person("ayse", RoleType.Staff, a, bar.Id);
            Person("can", RoleType.Staff, a, kasa.Id);
            Person("bora", RoleType.Staff, b);
            Person("yabanci", RoleType.Owner, null, tenant: w.OtherTenant);
            w._tenant.CurrentTenantId = null; // iki işletme birden: TenantId satırda yazılı kalsın
            await db.SaveChangesAsync();
        });
        return w;
    }

    public async Task<T> SendAsync<T>(string who, IRequest<T> request)
    {
        await using var scope = Services.CreateAsyncScope();
        Login(who);
        return await scope.ServiceProvider.GetRequiredService<IMediator>().Send(request);
    }

    public async Task SendAsync(string who, IRequest request)
    {
        await using var scope = Services.CreateAsyncScope();
        Login(who);
        await scope.ServiceProvider.GetRequiredService<IMediator>().Send(request);
    }

    // Oturumsuz uç: ne kullanıcı ne işletme belli.
    public async Task<T> AnonAsync<T>(IRequest<T> request)
    {
        await using var scope = Services.CreateAsyncScope();
        (_current.CurrentUserId, _tenant.CurrentTenantId) = (null, null);
        return await scope.ServiceProvider.GetRequiredService<IMediator>().Send(request);
    }

    public async Task AnonAsync(IRequest request)
    {
        await using var scope = Services.CreateAsyncScope();
        (_current.CurrentUserId, _tenant.CurrentTenantId) = (null, null);
        await scope.ServiceProvider.GetRequiredService<IMediator>().Send(request);
    }

    public FakeEmailSender Mail => (FakeEmailSender)Services.GetRequiredService<IEmailSender>();

    private void Login(string who) => (_current.CurrentUserId, _tenant.CurrentTenantId) = (Id[who], who == "yabanci" ? OtherTenant : Tenant);

    public async Task<T> DbAsync<T>(Func<ShiftDbContext, Task<T>> work)
    {
        await using var scope = Services.CreateAsyncScope();
        _tenant.CurrentTenantId = Tenant;
        return await work(scope.ServiceProvider.GetRequiredService<ShiftDbContext>());
    }

    public Task DbAsync(Func<ShiftDbContext, Task> work) => DbAsync(async db => { await work(db); return 0; });

    public string[] Disk() => Directory.Exists(Folder) ? Directory.GetFiles(Folder, "*", SearchOption.AllDirectories) : [];

    public void Dispose()
    {
        Services.Dispose();
        if (Directory.Exists(Folder)) Directory.Delete(Folder, true);
    }

    public static byte[] Pdf(int n = 1) => System.Text.Encoding.ASCII.GetBytes($"%PDF-1.7\nbelge {n} GIZLI-METIN");
}
