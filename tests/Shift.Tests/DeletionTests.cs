using MediatR;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata;
using Microsoft.Extensions.DependencyInjection;
using Shift.Application.Common.Behaviors;
using Shift.Application.Common.Exceptions;
using Shift.Application.Common.Interfaces;
using Shift.Application.Features.Staff.Erase;
using Shift.Application.Features.Staff.List;
using Shift.Application.Features.Staff.Reactivate;
using Shift.Application.Features.Staff.ResendInvite;
using Shift.Domain.Common;
using Shift.Domain.Entities;
using Shift.Infrastructure.MultiTenancy;
using Shift.Infrastructure.Persistence;
using Shift.Infrastructure.Storage;

namespace Shift.Tests;

// KVKK silme aracı. Gerçek veritabanında denenir: yabancı anahtarlar ve sıra bellek içinde görünmez.
public class DeletionTests : IClassFixture<PostgresFixture>
{
    private const string Name = "Zeynep Silinecek";
    private readonly PostgresFixture _pg;
    public DeletionTests(PostgresFixture pg) => _pg = pg;

    private async Task<T> AsAsync<T>(Guid? tenant, Guid? user, Func<IServiceProvider, Task<T>> work)
    {
        await using var scope = _pg.Services.CreateAsyncScope();
        if (tenant is { } t) scope.ServiceProvider.GetRequiredService<TenantProvider>().SetTenantId(t);
        if (user is { } u) scope.ServiceProvider.GetRequiredService<CurrentUserProvider>().SetUserId(u);
        return await work(scope.ServiceProvider);
    }

    private Task SendAsync(Guid tenant, Guid user, IRequest request)
        => AsAsync(tenant, user, async sp => { await sp.GetRequiredService<IMediator>().Send(request); return 0; });

    private sealed record Kafe(Guid Tenant, Guid Owner, Guid Person, string PhotoKey, string DocumentKey);

    // Her tabloya bir satır yazar, bütün bağlantıları kurar. Yeni bir tablo eklenince o da kendiliğinden dolar.
    private Task<Kafe> FillAsync(string name) => AsAsync(null, null, async sp =>
    {
        var db = sp.GetRequiredService<ShiftDbContext>();
        var mark = Guid.NewGuid().ToString("N")[..6]; // benzersiz sütunlar çakışmasın
        var tenant = new Tenant { Name = name };
        var made = new Dictionary<Type, object> { [typeof(Tenant)] = tenant, [typeof(Role)] = await db.Roles.FirstAsync(r => r.Type == RoleType.Staff) };
        db.Add(tenant);

        void Make(IEntityType type)
        {
            if (made.ContainsKey(type.ClrType)) return;
            var row = Activator.CreateInstance(type.ClrType)!;
            made[type.ClrType] = row;
            foreach (var p in type.GetProperties().Where(p => p.PropertyInfo is not null && !p.IsPrimaryKey()))
            {
                if (p.ClrType == typeof(string)) p.PropertyInfo!.SetValue(row, mark);
                if (p.ClrType == typeof(DateTime)) p.PropertyInfo!.SetValue(row, DateTime.UtcNow);
            }
            foreach (var fk in type.GetForeignKeys().Where(f => f.PrincipalEntityType != type))
            {
                Make(fk.PrincipalEntityType);
                var id = made[fk.PrincipalEntityType.ClrType].GetType().GetProperty("Id")!.GetValue(made[fk.PrincipalEntityType.ClrType]);
                fk.Properties[0].PropertyInfo!.SetValue(row, id);
            }
            if (row is ITenantEntity t) t.TenantId = tenant.Id;
            db.Add(row);
        }
        foreach (var type in db.Model.GetEntityTypes().Where(t => !t.IsOwned() && t.ClrType != typeof(DeletionRecord) && t.ClrType != typeof(CardCode))) Make(type); // kart kodu işletme tablosu değil

        var person = (User)made[typeof(User)];
        (person.FullName, person.Email, person.PhoneNumber, person.IsActive) = (Name, $"{Guid.NewGuid():N}@x.com", "0555", false);
        // Yabancı anahtarı olmayan kişi alanları.
        foreach (var row in made.Values.Where(r => r is not User))
            if (row.GetType().GetProperty("UserId") is { } p && (p.PropertyType == typeof(Guid) || p.PropertyType == typeof(Guid?))) p.SetValue(row, person.Id);
        ((CoverRequest)made[typeof(CoverRequest)]).FromUserId = person.Id;
        ((Notification)made[typeof(Notification)]).Message = $"{Name} geç kaldı.";

        var owner = new User { TenantId = tenant.Id, FullName = "Sahip", Email = $"{Guid.NewGuid():N}@x.com", PasswordHash = "x", IsActive = true };
        db.AddRange(owner, new UserRole { TenantId = tenant.Id, UserId = owner.Id, RoleId = (await db.Roles.FirstAsync(r => r.Type == RoleType.Owner)).Id },
            new Notification { TenantId = tenant.Id, UserId = owner.Id, Message = $"{Name} izin istedi." },
            new Notification { TenantId = tenant.Id, UserId = owner.Id, Message = "Kapanış listesi bitmedi." });
        // Bekleyen takas: karşı tarafa giden iptal bildirimi silinen adı taşımamalı.
        (((ShiftTrade)made[typeof(ShiftTrade)]).RequesterUserId, ((ShiftTrade)made[typeof(ShiftTrade)]).TargetUserId) = (person.Id, owner.Id);
        var photo = (Attachment)made[typeof(Attachment)];
        photo.StorageKey = $"task/{Guid.NewGuid():N}/a.jpg";
        ((TimeClock)made[typeof(TimeClock)]).RejectedAt = DateTime.UtcNow;
        ((PayrollLayout)made[typeof(PayrollLayout)]).Settings = "{}";   // jsonb
        ((ClockBreak)made[typeof(ClockBreak)]).StartTime = DateTime.UtcNow; // yanıtsız istek değil, mola
        var documentKey = await sp.GetRequiredService<IDocumentStore>().SaveAsync(tenant.Id, "%PDF-1.7"u8.ToArray(), default);
        ((DocumentFile)made[typeof(DocumentFile)]).StorageKey = documentKey;
        await db.SaveChangesAsync();
        await sp.GetRequiredService<LocalFileStorage>().SaveAsync(photo.StorageKey, AttachmentTests.Jpeg(1), default);
        return new Kafe(tenant.Id, owner.Id, person.Id, photo.StorageKey, documentKey);
    });

    // İşletmenin tablolarındaki satır sayıları.
    private Task<Dictionary<string, int>> CountAsync(Guid tenant) => AsAsync(null, null, async sp =>
    {
        var db = sp.GetRequiredService<ShiftDbContext>();
        var counts = new Dictionary<string, int>();
        foreach (var table in TenantEraser.Tables(db.Model))
            counts[table] = await db.Database.SqlQueryRaw<int>($"SELECT count(*)::int AS \"Value\" FROM \"{table}\" WHERE \"TenantId\" = {{0}}", tenant).SingleAsync();
        return counts;
    });

    private bool HasFile(string key) => _pg.Services.CreateScope().ServiceProvider.GetRequiredService<LocalFileStorage>() is var f
        && f.TryOpenRead(key, out var s, out _) && Close(s);
    private static bool Close(Stream s) { s.Dispose(); return true; }

    private Task DeleteAsync(Guid tenant, string? typed)
        => AsAsync(null, null, async sp => { await sp.GetRequiredService<TenantEraser>().DeleteAsync(tenant, typed, default); return 0; });

    private Task SuspendAsync(Guid tenant) => AsAsync(null, null, sp =>
        sp.GetRequiredService<ShiftDbContext>().Tenants.Where(t => t.Id == tenant).ExecuteUpdateAsync(s => s.SetProperty(t => t.IsActive, false)));

    [PostgresFact]
    public async Task Isletme_Silinince_Hicbir_Tabloda_Satiri_Kalmaz_Digerine_Dokunulmaz()
    {
        var gone = await FillAsync("Kapanan Kafe");
        var stays = await FillAsync("Duran Kafe");
        var before = await CountAsync(stays.Tenant);
        Assert.True(before.Count > 40);
        Assert.All(before, t => Assert.True(t.Value > 0, $"{t.Key} boş: test bu tabloyu denemiyor."));

        // Askıya alınmadan ve adı doğru yazılmadan silinmez.
        await Assert.ThrowsAsync<InvalidOperationException>(() => DeleteAsync(gone.Tenant, "Kapanan Kafe"));
        await SuspendAsync(gone.Tenant);
        await Assert.ThrowsAsync<InvalidOperationException>(() => DeleteAsync(gone.Tenant, "Kapanan"));
        await Assert.ThrowsAsync<InvalidOperationException>(() => DeleteAsync(gone.Tenant, null));
        await Assert.ThrowsAsync<KeyNotFoundException>(() => DeleteAsync(Guid.NewGuid(), "x"));
        Assert.All(await CountAsync(gone.Tenant), t => Assert.True(t.Value > 0));

        var code = new CardCode { Code = "NOT" + Guid.NewGuid().ToString("N")[..8].ToUpperInvariant(), UsedAt = DateTime.UtcNow, UsedByTenantId = gone.Tenant, Note = "Kapanan Kafe" };
        await AsAsync(null, null, async sp => { var db = sp.GetRequiredService<ShiftDbContext>(); db.CardCodes.Add(code); return await db.SaveChangesAsync(); });

        await DeleteAsync(gone.Tenant, " Kapanan Kafe ");

        Assert.All(await CountAsync(gone.Tenant), t => Assert.True(t.Value == 0, $"{t.Key} silinmedi."));
        Assert.Equal(before, await CountAsync(stays.Tenant));
        Assert.False(HasFile(gone.PhotoKey));
        Assert.True(HasFile(stays.PhotoKey));
        Assert.False(File.Exists(Path.Combine(_pg.Documents, gone.DocumentKey)));
        Assert.True(File.Exists(Path.Combine(_pg.Documents, stays.DocumentKey)));
        await AsAsync(null, null, async sp =>
        {
            var db = sp.GetRequiredService<ShiftDbContext>();
            Assert.False(await db.Tenants.AnyAsync(t => t.Id == gone.Tenant));
            Assert.Null((await db.CardCodes.SingleAsync(c => c.Id == code.Id)).Note); // kod durur, adı yazan not gider
            Assert.Single(await db.DeletionRecords.Where(d => d.TenantId == gone.Tenant && d.Kind == DeletionKind.Business).ToListAsync());
            return 0;
        });
    }

    [PostgresFact]
    public async Task Ayrilan_Kisinin_Bilgileri_Gider_Saat_Ve_Bordro_Durur()
    {
        var k = await FillAsync("Kafe");
        await SendAsync(k.Tenant, k.Owner, new EraseStaffCommand(k.Person));

        var left = await CountAsync(k.Tenant);
        string[] gone = ["Availabilities", "TimeOffRequests", "LeaveEntries", "StaffDocuments", "TrainingProgresses", "ShiftPulses", "ShiftThanks",
            "ShiftNoteReads", "AnnouncementRecipients", "CoverOffers", "Feedbacks", "ConsentRecords", "PushSubscriptions", "RefreshTokens", "OneTimeTokens",
            "DocumentFiles", "StaffLists", "StaffListSteps"];
        Assert.All(gone, t => Assert.True(left[t] == 0, $"{t} silinmedi."));
        Assert.All(left.Where(t => !gone.Contains(t.Key)), t => Assert.True(t.Value > 0, $"{t.Key} silinmemeliydi."));

        await AsAsync(k.Tenant, k.Owner, async sp =>
        {
            var db = sp.GetRequiredService<ShiftDbContext>();
            var u = await db.Users.SingleAsync(x => x.Id == k.Person);
            Assert.Equal((EraseStaffHandler.ErasedName, null, "", false), (u.FullName, u.PhoneNumber, u.PasswordHash, u.IsActive));
            Assert.EndsWith("@silindi.invalid", u.Email);
            Assert.NotNull(u.ErasedAt);
            // Başkalarının kutusunda da adı kalmaz; ilgisiz bildirim durur.
            Assert.Equal(["Kapanış listesi bitmedi.", "Silinen kişi ile takasın iptal oldu."],
                await db.Notifications.OrderBy(n => n.Message).Select(n => n.Message).ToListAsync());
            // Reddedilmiş girişin de notları silinir, satırı durur.
            var clock = await db.TimeClocks.IgnoreQueryFilters([TimeClock.RejectedFilter]).SingleAsync();
            Assert.Equal((null, null, null, true), (clock.CorrectionNote, clock.RequestNote, clock.RejectNote, clock.RejectedAt is not null));
            Assert.Null((await db.ShiftTrades.SingleAsync()).Note);
            Assert.Null((await db.TimeClockChanges.SingleAsync()).Note); // geçmiş satırı durur, neden gider
            Assert.Null((await db.ShiftSwaps.SingleAsync()).Note);
            // Stok hareketi ve sipariş işletmenindir: satır durur, kişinin yazdığı not gider.
            Assert.Equal((null, null), ((await db.StockMovements.SingleAsync()).Note, (await db.StockOrders.SingleAsync()).Note));
            // Mola saat gibi durur, yazılan metinler gider.
            var rest = await db.ClockBreaks.SingleAsync();
            Assert.Equal((null, null, null, true), (rest.RequestNote, rest.RejectNote, rest.CorrectionNote, rest.StartTime is not null));
            Assert.Equal((DeletionKind.Person, k.Person, k.Owner),
                await db.DeletionRecords.Where(d => d.TenantId == k.Tenant).Select(d => new ValueTuple<DeletionKind, Guid, Guid>(d.Kind, d.PersonId!.Value, d.ByUserId!.Value)).SingleAsync());
            // Davet bekliyor sanılmaz, geri de açılamaz.
            var row = (await sp.GetRequiredService<IMediator>().Send(new ListStaffQuery())).Single(s => s.Id == k.Person);
            Assert.True(row is { InviteAccepted: true, ErasedAt: not null });
            return 0;
        });
        await Assert.ThrowsAsync<InvalidOperationException>(() => SendAsync(k.Tenant, k.Owner, new ReactivateStaffCommand(k.Person)));
        await Assert.ThrowsAsync<KeyNotFoundException>(() => SendAsync(k.Tenant, k.Owner, new EraseStaffCommand(k.Person)));
    }

    [PostgresFact]
    public async Task Hic_Calismamis_Davetli_Tamamen_Silinir_Yetkisiz_Ve_Aktif_Kisi_Silinemez()
    {
        var k = await FillAsync("Kafe");
        var (invited, manager, branch) = await AsAsync(k.Tenant, null, async sp =>
        {
            var db = sp.GetRequiredService<ShiftDbContext>();
            var b = await db.Branches.Select(x => x.Id).SingleAsync();
            User Person(string name, bool active) => new() { FullName = name, Email = $"{Guid.NewGuid():N}@x.com", IsActive = active };
            var (i, m) = (Person("Davetli", false), Person("Müdür", true));
            db.AddRange(i, m, new UserRole { UserId = m.Id, RoleId = (await db.Roles.FirstAsync(r => r.Type == RoleType.Manager)).Id },
                new UserBranch { UserId = m.Id, BranchId = b }, new UserBranch { UserId = i.Id, BranchId = b },
                new StockMovement { ItemId = await db.StockItems.Select(x => x.Id).SingleAsync(), Kind = StockMovementKind.Waste, Delta = -1, Note = "Davetli döktü", CreatedByUserId = i.Id },
                new Domain.Entities.Shift { BranchId = b, PositionId = await db.Positions.Select(p => p.Id).SingleAsync(), UserId = i.Id,
                    StartTime = DateTime.UtcNow.AddDays(3), EndTime = DateTime.UtcNow.AddDays(3).AddHours(8), Status = ShiftStatus.Published });
            await db.SaveChangesAsync();
            return (i.Id, m.Id, b);
        });
        await Assert.ThrowsAsync<ForbiddenAccessException>(() => SendAsync(k.Tenant, manager, new EraseStaffCommand(invited)));
        await Assert.ThrowsAsync<InvalidOperationException>(() => SendAsync(k.Tenant, k.Owner, new EraseStaffCommand(manager)));
        await Assert.ThrowsAsync<InvalidOperationException>(() => SendAsync(k.Tenant, k.Owner, new EraseStaffCommand(k.Owner)));
        var other = await FillAsync("Başka Kafe");
        await Assert.ThrowsAsync<KeyNotFoundException>(() => SendAsync(other.Tenant, other.Owner, new EraseStaffCommand(invited)));

        await SuspendAsync(k.Tenant); // salt okunur işletmede de çalışır
        await SendAsync(k.Tenant, k.Owner, new EraseStaffCommand(invited));
        await AsAsync(k.Tenant, null, async sp =>
        {
            var db = sp.GetRequiredService<ShiftDbContext>();
            Assert.False(await db.Users.AnyAsync(u => u.Id == invited));
            var waste = await db.StockMovements.SingleAsync(m => m.Kind == StockMovementKind.Waste);
            Assert.Equal((null, null), (waste.CreatedByUserId, waste.Note));
            Assert.Null((await db.Shifts.SingleAsync(s => s.Status == ShiftStatus.Published)).UserId);
            return 0;
        });
        Assert.NotEqual(Guid.Empty, branch);
    }

    [Fact]
    public void Silme_Salt_Okunurken_De_Acik() => Assert.False(SubscriptionGate.Closes(new EraseStaffCommand(Guid.NewGuid())));
}
