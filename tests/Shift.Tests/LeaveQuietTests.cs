using MediatR;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Shift.Application.Common.Exceptions;
using Shift.Application.Common.Services;
using Shift.Application.Features.Announcements.Audience;
using Shift.Application.Features.Announcements.Create;
using Shift.Application.Features.Announcements.Get;
using Shift.Application.Features.Announcements.List;
using Shift.Application.Features.Announcements.Manage;
using Shift.Application.Features.Announcements.Mine;
using Shift.Application.Features.Announcements.Read;
using Shift.Application.Features.ShiftPool.Give;
using Shift.Application.Features.Shifts.PublishShift;
using Shift.Application.Features.Shifts.Update;
using Shift.Application.Features.Staff.Deactivate;
using Shift.Application.Features.Staff.Erase;
using Shift.Application.Features.Tasks.Create;
using Shift.Application.Features.TimeOff.Create;
using Shift.Domain.Entities;
using Shift.Infrastructure.Background;
using Shift.Infrastructure.MultiTenancy;
using Shift.Infrastructure.Persistence;
using ShiftEntity = Shift.Domain.Entities.Shift;

namespace Shift.Tests;

// İzinli kişiye giden ve gitmeyen bildirimler (LeaveQuiet). Gerçek veritabanında, bütün boru hattından
// (yetki, doğrulama) geçerek. Kurallar: gruba giden günlük iş izinliye gitmez; kişinin kendisiyle ilgili
// olan ve bütün ekibe duyuru gider.
public class LeaveQuietTests : IClassFixture<PostgresFixture>
{
    private readonly PostgresFixture _pg;
    public LeaveQuietTests(PostgresFixture pg) => _pg = pg;

    private static DateOnly Today => DateOnly.FromDateTime(BusinessTime.Now());
    private static DateTime At(DateOnly day, int hour) => day.ToDateTime(new TimeOnly(hour, 0), DateTimeKind.Utc);

    private sealed class World
    {
        public Guid Tenant, A, B, Barista;
        public readonly Dictionary<string, Guid> Id = new();
    }

    private async Task<T> Scope<T>(Guid? tenant, Guid? user, Func<IServiceProvider, Task<T>> work)
    {
        await using var scope = _pg.Services.CreateAsyncScope();
        if (tenant is { } t) scope.ServiceProvider.GetRequiredService<TenantProvider>().SetTenantId(t);
        if (user is { } u) scope.ServiceProvider.GetRequiredService<CurrentUserProvider>().SetUserId(u);
        return await work(scope.ServiceProvider);
    }

    private Task<T> Db<T>(World w, Func<ShiftDbContext, Task<T>> work)
        => Scope(w.Tenant, null, sp => work(sp.GetRequiredService<ShiftDbContext>()));

    private Task Save(World w, params object[] rows) => Db(w, async db => { db.AddRange(rows); return await db.SaveChangesAsync(); });

    private Task<T> Send<T>(World w, string who, IRequest<T> request)
        => Scope(w.Tenant, w.Id[who], sp => sp.GetRequiredService<IMediator>().Send(request));

    private Task Send(World w, string who, IRequest request)
        => Scope(w.Tenant, w.Id[who], async sp => { await sp.GetRequiredService<IMediator>().Send(request); return 0; });

    // Bu bildirim türünü alan kişiler.
    private Task<HashSet<Guid>> Got(World w, NotificationType type)
        => Db(w, async db => (await db.Notifications.Where(n => n.Type == type).Select(n => n.UserId).ToListAsync()).ToHashSet());

    // Bu kayıt (görev, duyuru, izin talebi) için bildirim alan kişiler.
    private Task<HashSet<Guid>> GotFor(World w, Guid relatedId)
        => Db(w, async db => (await db.Notifications.Where(n => n.RelatedEntityId == relatedId).Select(n => n.UserId).ToListAsync()).ToHashSet());

    private HashSet<Guid> Ids(World w, params string[] names) => names.Select(n => w.Id[n]).ToHashSet();

    private async Task AddBranchAsync(World w, string name, Action<Guid> set)
    {
        var branch = new Branch { TenantId = w.Tenant, Name = name };
        await Scope(null, null, async sp =>
        {
            var db = sp.GetRequiredService<ShiftDbContext>();
            db.Add(branch);
            return await db.SaveChangesAsync();
        });
        set(branch.Id);
    }

    private Task AddPersonAsync(World w, string name, RoleType role, Guid? branch, bool barista)
        => Scope(null, null, async sp =>
        {
            var db = sp.GetRequiredService<ShiftDbContext>();
            var roleId = await db.Roles.Where(r => r.Type == role).Select(r => r.Id).SingleAsync();
            var user = new User
            {
                TenantId = w.Tenant, FullName = name, Email = $"{Guid.NewGuid():N}@x.com", PasswordHash = "x", IsActive = true,
                EmailVerifiedAt = DateTime.UtcNow, PositionId = barista ? w.Barista : null
            };
            db.AddRange(user, new UserRole { TenantId = w.Tenant, UserId = user.Id, RoleId = roleId });
            if (branch is { } b) db.Add(new UserBranch { TenantId = w.Tenant, UserId = user.Id, BranchId = b });
            w.Id[name] = user.Id;
            return await db.SaveChangesAsync();
        });

    // Kurulum: sahip; A şubesinde iki müdür; B şubesinde bir müdür; A şubesinde Barista'lar (elif, can, ali, zeynep, ayla).
    private async Task<World> WorldAsync()
    {
        var tenant = new Tenant { Name = "İşletme" };
        var w = new World { Tenant = tenant.Id };
        await Scope(null, null, async sp =>
        {
            var db = sp.GetRequiredService<ShiftDbContext>();
            var a = new Branch { TenantId = tenant.Id, Name = "A" };
            var b = new Branch { TenantId = tenant.Id, Name = "B" };
            var barista = new Position { TenantId = tenant.Id, Name = "Barista" };
            db.AddRange(tenant, a, b, barista);
            await db.SaveChangesAsync();
            (w.A, w.B, w.Barista) = (a.Id, b.Id, barista.Id);
            return 0;
        });
        await AddPersonAsync(w, "sahip", RoleType.Owner, null, false);
        await AddPersonAsync(w, "mudur", RoleType.Manager, w.A, false);
        await AddPersonAsync(w, "mudur2", RoleType.Manager, w.A, false);
        await AddPersonAsync(w, "mudurB", RoleType.Manager, w.B, false);
        foreach (var name in new[] { "elif", "can", "ali", "zeynep", "ayla" })
            await AddPersonAsync(w, name, RoleType.Staff, w.A, true);
        await AddPersonAsync(w, "burak", RoleType.Staff, w.B, true);
        return w;
    }

    private Task Leave(World w, string who, DateOnly start, DateOnly end, TimeOffStatus status = TimeOffStatus.Approved)
        => Save(w, new TimeOffRequest { TenantId = w.Tenant, UserId = w.Id[who], StartDate = start, EndDate = end,
            Type = TimeOffType.Excuse, Status = status });

    private static ShiftEntity Shift(World w, string who, Guid branch, DateOnly day, ShiftStatus status) => new()
    {
        TenantId = w.Tenant, BranchId = branch, PositionId = w.Barista, UserId = w.Id[who],
        StartTime = At(day, 9), EndTime = At(day, 17), Status = status
    };

    private async Task<Guid> SaveShift(World w, ShiftEntity shift)
    {
        await Save(w, shift);
        return shift.Id;
    }

    private Task<int> Sweep(World w, DateTime now) => Scope(null, null, sp => ReminderSweep.RunAsync(sp.GetRequiredService<ShiftDbContext>(), now, default));

    private async Task<Guid> Announce(World w, string who, string title, Guid? branch, AnnouncementWorkday? workday = null)
        => (await Send(w, who, new CreateAnnouncementCommand(title, "Metin", branch, null, workday))).AnnouncementId;

    // ── A. İzinli kişiye gitmeyenler ──

    // 1. Pozisyona verilen görev: bugün izinli olan Barista'ya gitmez, diğerlerine gider.
    [PostgresFact]
    public async Task A1_Pozisyon_Gorevi_Bugun_Izinliye_Gitmez()
    {
        var w = await WorldAsync();
        await Leave(w, "elif", Today, Today);
        await Send(w, "mudur", new CreateTaskCommand(w.A, "Tezgah temizliği", null, null, TaskPriority.Medium, TaskCategory.Cleaning, null, w.Barista));
        Assert.Equal(Ids(w, "can", "ali", "zeynep", "ayla"), await Got(w, NotificationType.TaskAssigned));
    }

    // 2. Görevin son günü izinli olana gitmez (bugün izinli değilken).
    [PostgresFact]
    public async Task A2_Gorevin_Son_Gunu_Izinli_Olana_Gitmez()
    {
        var w = await WorldAsync();
        await Leave(w, "elif", Today.AddDays(2), Today.AddDays(2));
        await Send(w, "mudur", new CreateTaskCommand(w.A, "Son gün işi", null, At(Today.AddDays(2), 12), TaskPriority.Medium, TaskCategory.Cleaning, null, w.Barista));
        Assert.Equal(Ids(w, "can", "ali", "zeynep", "ayla"), await Got(w, NotificationType.TaskAssigned));
    }

    // 3. Bekleyen ve iptal edilmiş izin engellemez.
    [PostgresFact]
    public async Task A3_Bekleyen_Ya_Da_Iptal_Izin_Engellemez()
    {
        var w = await WorldAsync();
        await Leave(w, "elif", Today, Today, TimeOffStatus.Pending);
        await Leave(w, "can", Today, Today, TimeOffStatus.Cancelled);
        await Send(w, "mudur", new CreateTaskCommand(w.A, "Tezgah temizliği", null, null, TaskPriority.Medium, TaskCategory.Cleaning, null, w.Barista));
        Assert.Equal(Ids(w, "elif", "can", "ali", "zeynep", "ayla"), await Got(w, NotificationType.TaskAssigned));
    }

    // 4. Bugün izinli ama açık giriş kaydı olan kişi işte sayılır.
    [PostgresFact]
    public async Task A4_Izinli_Ama_Acik_Girisi_Olan_Isteye_Gider()
    {
        var w = await WorldAsync();
        await Leave(w, "elif", Today, Today);
        await Save(w, new TimeClock { TenantId = w.Tenant, UserId = w.Id["elif"], BranchId = w.A, CheckInTime = BusinessTime.Now(), Method = ClockMethod.Manual });
        await Send(w, "mudur", new CreateTaskCommand(w.A, "Tezgah temizliği", null, null, TaskPriority.Medium, TaskCategory.Cleaning, null, w.Barista));
        Assert.Equal(Ids(w, "elif", "can", "ali", "zeynep", "ayla"), await Got(w, NotificationType.TaskAssigned));
    }

    // 5. Havuzdaki vardiya: bugün izinli olana ve vardiyanın günü izinli olana gitmez; diğerlerine gider.
    [PostgresFact]
    public async Task A5_Havuzdaki_Vardiya_Izinlilere_Gitmez()
    {
        var w = await WorldAsync();
        await Leave(w, "elif", Today, Today);
        await Leave(w, "ali", Today.AddDays(3), Today.AddDays(3));
        var shiftId = await SaveShift(w, Shift(w, "can", w.A, Today.AddDays(3), ShiftStatus.Published));
        await Send(w, "can", new GiveShiftCommand(shiftId, "Yoğun gün"));
        Assert.Equal(Ids(w, "zeynep", "ayla"), await Got(w, NotificationType.ShiftUpForGrabs));
    }

    // 6. Hatırlatma: bir saat içinde başlayan vardiyası olan izinliye gitmez, izinli olmayana gider.
    [PostgresFact]
    public async Task A6_Vardiya_Hatirlatmasi_Izinliye_Gitmez()
    {
        var w = await WorldAsync();
        var now = BusinessTime.Now();
        await Leave(w, "elif", Today, Today.AddDays(1)); // gece 23.30'dan sonra vardiya ertesi güne düşer
        foreach (var who in new[] { "elif", "can" })
            await Save(w, new ShiftEntity { TenantId = w.Tenant, BranchId = w.A, PositionId = w.Barista, UserId = w.Id[who],
                StartTime = now.AddMinutes(30), EndTime = now.AddHours(4), Status = ShiftStatus.Published });
        await Sweep(w, now);
        Assert.Equal(Ids(w, "can"), await Got(w, NotificationType.ShiftReminder));
    }

    // 7. Şubede iki müdür: izinli müdüre yönetici haberi gitmez, ötekine gider. Tek müdür izinliyse sahibe gider.
    [PostgresFact]
    public async Task A7_Izinli_Mudur_Yonetici_Haberi_Almaz()
    {
        var w = await WorldAsync();
        await Leave(w, "mudur", Today, Today);

        // Haber (Notifier.RecipientsAsync): izinli müdür çıkar.
        var recipients = await Db(w, db => Notifier.RecipientsAsync(db, w.A, Permission.Schedule, null, default));
        Assert.Equal(Ids(w, "mudur2"), recipients.ToHashSet());

        // Onay isteği (Notifier.AddToApproversAsync, izin talebi üzerinden): yalnız ötekine.
        var request = await Send(w, "elif", new CreateTimeOffCommand(Today.AddDays(10), Today.AddDays(10), TimeOffType.Excuse, null));
        Assert.Equal(Ids(w, "mudur2"), await GotFor(w, request.TimeOffRequestId));

        // Tek müdürü izinde olan şubede haber sahibe gider.
        var c = Guid.Empty;
        await AddBranchAsync(w, "C", id => c = id);
        await AddPersonAsync(w, "tekMudur", RoleType.Manager, c, false);
        await AddPersonAsync(w, "cal", RoleType.Staff, c, true);
        await Leave(w, "tekMudur", Today, Today);
        var cRecipients = await Db(w, db => Notifier.RecipientsAsync(db, c, Permission.Schedule, null, default));
        Assert.Equal(Ids(w, "sahip"), cRecipients.ToHashSet());
        var cRequest = await Send(w, "cal", new CreateTimeOffCommand(Today.AddDays(10), Today.AddDays(10), TimeOffType.Excuse, null));
        Assert.Equal(Ids(w, "sahip"), await GotFor(w, cRequest.TimeOffRequestId));
    }

    // ── B. İzinliye gidenler ──

    // 8. Adına verilen görev (AssignedUserId) izinliye de gider.
    [PostgresFact]
    public async Task B8_Adina_Verilen_Gorev_Izinliye_Gider()
    {
        var w = await WorldAsync();
        await Leave(w, "elif", Today, Today);
        await Send(w, "mudur", new CreateTaskCommand(w.A, "Sana özel", null, null, TaskPriority.Medium, TaskCategory.Cleaning, w.Id["elif"], null));
        Assert.Equal(Ids(w, "elif"), await Got(w, NotificationType.TaskAssigned));
    }

    // 9. İzinliyken haftası yayınlanınca ShiftPublished; yayındaki vardiyası değişince ShiftChanged gider.
    [PostgresFact]
    public async Task B9_Izinlinin_Vardiyasi_Yayin_Ve_Degisiklik_Haberi_Alir()
    {
        var w = await WorldAsync();
        await Leave(w, "elif", Today, Today.AddDays(5));
        var draftId = await SaveShift(w, Shift(w, "elif", w.A, Today.AddDays(2), ShiftStatus.Draft));
        await Send(w, "mudur", new PublishShiftCommand(draftId));
        Assert.Equal(Ids(w, "elif"), await Got(w, NotificationType.ShiftPublished));

        var publishedId = await SaveShift(w, Shift(w, "elif", w.A, Today.AddDays(3), ShiftStatus.Published));
        await Send(w, "mudur", new UpdateShiftCommand(publishedId, w.Barista, w.Id["elif"], At(Today.AddDays(3), 10), At(Today.AddDays(3), 18), null));
        Assert.Equal(Ids(w, "elif"), await Got(w, NotificationType.ShiftChanged));
    }

    // 10. "Tüm şube" duyurusu izinliye de gider.
    [PostgresFact]
    public async Task B10_Tum_Sube_Duyurusu_Izinliye_Gider()
    {
        var w = await WorldAsync();
        await Leave(w, "elif", Today, Today);
        var id = await Announce(w, "mudur", "Genel", w.A);
        Assert.Contains(w.Id["elif"], await Db(w, db => db.AnnouncementRecipients.Where(r => r.AnnouncementId == id).Select(r => r.UserId).ToListAsync()));
        Assert.Contains(w.Id["elif"], await GotFor(w, id));
    }

    // ── C. Duyuru ──

    // 11. Güne özel (bugün): bu şubede bugün yayınlanmış vardiyası ya da açık girişi olan alır; diğerleri almaz.
    [PostgresFact]
    public async Task C11_Bugun_Duyurusu_Dogru_Kisilere_Gider()
    {
        var w = await WorldAsync();
        await SaveShift(w, Shift(w, "can", w.A, Today, ShiftStatus.Published));              // alır
        await SaveShift(w, Shift(w, "elif", w.A, Today, ShiftStatus.Draft));                 // taslak: almaz
        await SaveShift(w, Shift(w, "zeynep", w.A, Today, ShiftStatus.Published));           // izinli: almaz
        await Leave(w, "zeynep", Today, Today);
        await SaveShift(w, Shift(w, "burak", w.B, Today, ShiftStatus.Published));            // başka şube: almaz
        await Save(w, new TimeClock { TenantId = w.Tenant, UserId = w.Id["ayla"], BranchId = w.A, CheckInTime = BusinessTime.Now(), Method = ClockMethod.Manual }); // vardiyasız, içeride: alır

        var created = await Send(w, "mudur", new CreateAnnouncementCommand("Bugün", "Metin", w.A, null, AnnouncementWorkday.Today));
        Assert.Equal(2, created.RecipientCount);
        Assert.Equal(Ids(w, "can", "ayla"), await GotFor(w, created.AnnouncementId));
        Assert.Equal(Ids(w, "can", "ayla"), (await Db(w, db => db.AnnouncementRecipients.Where(r => r.AnnouncementId == created.AnnouncementId).Select(r => r.UserId).ToListAsync())).ToHashSet());
    }

    // 12. Güne özel (yarın): yalnız yarınki vardiyası olanlar; bugün çalışan almaz.
    [PostgresFact]
    public async Task C12_Yarin_Duyurusu_Yalniz_Yarinkileri_Alir()
    {
        var w = await WorldAsync();
        await SaveShift(w, Shift(w, "can", w.A, Today.AddDays(1), ShiftStatus.Published));   // yarın çalışır: alır
        await SaveShift(w, Shift(w, "elif", w.A, Today, ShiftStatus.Published));              // yalnız bugün: almaz
        await Save(w, new TimeClock { TenantId = w.Tenant, UserId = w.Id["ayla"], BranchId = w.A, CheckInTime = BusinessTime.Now(), Method = ClockMethod.Manual }); // bugün içeride: almaz

        var created = await Send(w, "mudur", new CreateAnnouncementCommand("Yarın", "Metin", w.A, null, AnnouncementWorkday.Tomorrow));
        Assert.Equal(Ids(w, "can"), await GotFor(w, created.AnnouncementId));
    }

    // 13. Güne özel duyuru: MyAnnouncementsQuery yalnız alana ve yazana gösterir; GetAnnouncementQuery almayana ForbiddenAccessException.
    [PostgresFact]
    public async Task C13_Gune_Ozel_Duyuru_Yalniz_Alana_Gosterilir()
    {
        var w = await WorldAsync();
        await SaveShift(w, Shift(w, "can", w.A, Today, ShiftStatus.Published));
        var created = await Send(w, "mudur", new CreateAnnouncementCommand("Bugün", "Metin", w.A, null, AnnouncementWorkday.Today));

        Assert.Contains((await Send(w, "can", new MyAnnouncementsQuery())), a => a.Id == created.AnnouncementId);
        Assert.DoesNotContain((await Send(w, "elif", new MyAnnouncementsQuery())), a => a.Id == created.AnnouncementId);
        await Assert.ThrowsAsync<ForbiddenAccessException>(() => Send(w, "elif", new GetAnnouncementQuery(created.AnnouncementId)));
    }

    // 14. Doğrulayıcı: güne özel duyuruda şube şart, rol olamaz.
    [Fact]
    public void C14_Gune_Ozel_Duyuru_Dogrulamasi()
    {
        var validator = new CreateAnnouncementValidator();
        Assert.False(validator.Validate(new CreateAnnouncementCommand("Başlık", "Metin", null, null, AnnouncementWorkday.Today)).IsValid);
        Assert.False(validator.Validate(new CreateAnnouncementCommand("Başlık", "Metin", Guid.NewGuid(), RoleType.Staff, AnnouncementWorkday.Today)).IsValid);
        Assert.True(validator.Validate(new CreateAnnouncementCommand("Başlık", "Metin", Guid.NewGuid(), null, AnnouncementWorkday.Today)).IsValid);
    }

    // 15. Okundu: ReadAt dolar, bildirim okunur, sayaç artar; ikinci çağrı ReadAt'i değiştirmez; yazan sayılmaz.
    [PostgresFact]
    public async Task C15_Okundu_Isaretleme_Ve_Sayaclar()
    {
        var w = await WorldAsync();
        var id1 = await Announce(w, "mudur", "Bir", w.A);
        var id2 = await Announce(w, "mudur", "İki", w.A);

        await Send(w, "elif", new ReadAnnouncementsCommand([id1]));
        var (rows, notes, firstRead) = await Db(w, async db =>
        {
            var r = await db.AnnouncementRecipients.Where(x => x.UserId == w.Id["elif"]).Select(x => new { x.AnnouncementId, x.ReadAt }).ToListAsync();
            var n = await db.Notifications.Where(x => x.UserId == w.Id["elif"] && x.Type == NotificationType.AnnouncementPosted).Select(x => new { x.RelatedEntityId, x.IsRead }).ToListAsync();
            var other = await db.AnnouncementRecipients.Where(x => x.UserId == w.Id["can"] && x.AnnouncementId == id1).Select(x => x.ReadAt).SingleAsync();
            return (r, n, (r.Single(x => x.AnnouncementId == id1).ReadAt, other));
        });
        Assert.NotNull(firstRead.Item1);
        Assert.Null(rows.Single(x => x.AnnouncementId == id2).ReadAt);
        Assert.Null(firstRead.other);
        Assert.True(notes.Single(x => x.RelatedEntityId == id1).IsRead);
        Assert.False(notes.Single(x => x.RelatedEntityId == id2).IsRead);

        await Send(w, "elif", new ReadAnnouncementsCommand([id1]));
        var again = await Db(w, db => db.AnnouncementRecipients.Where(x => x.UserId == w.Id["elif"] && x.AnnouncementId == id1).Select(x => x.ReadAt).SingleAsync());
        Assert.Equal(firstRead.Item1, again);

        var recipientRows = await Db(w, db => db.AnnouncementRecipients.Where(r => r.AnnouncementId == id1).Select(r => r.UserId).ToListAsync());
        Assert.DoesNotContain(w.Id["mudur"], recipientRows);
        var listed = (await Send(w, "mudur", new ListAnnouncementsQuery(w.A, null))).ToDictionary(a => a.Id);
        Assert.Equal((recipientRows.Count, 1), (listed[id1].RecipientCount, listed[id1].ReadCount));
        Assert.Equal(0, listed[id2].ReadCount);
        var mine = (await Send(w, "elif", new MyAnnouncementsQuery())).ToDictionary(a => a.Id);
        Assert.Equal((0, 0), (mine[id1].RecipientCount, mine[id1].ReadCount));
    }

    // 16. Okuyanlar: müdür adları görür; personel ve başka şubenin müdürü görmez; başka işletme hiçbir ad görmez.
    [PostgresFact]
    public async Task C16_Okuyanlari_Yalniz_Yetkili_Gorur()
    {
        var w = await WorldAsync();
        var id = await Announce(w, "mudur", "Bir", w.A);
        Assert.Contains((await Send(w, "mudur", new AnnouncementReadersQuery(id))), r => r.FullName == "elif");
        await Assert.ThrowsAsync<ForbiddenAccessException>(() => Send(w, "elif", new AnnouncementReadersQuery(id)));
        await Assert.ThrowsAsync<ForbiddenAccessException>(() => Send(w, "mudurB", new AnnouncementReadersQuery(id)));
        var other = await WorldAsync();
        Assert.Empty(await Send(other, "sahip", new AnnouncementReadersQuery(id)));
    }

    // 17. Hedef listesi: hesabı açılmamış Unreached'de; ayrılmış hiçbirinde; soran Names'de yok.
    [PostgresFact]
    public async Task C17_Hedef_Listesi_Hesabi_Acilmamis_Ve_Ayrilmis()
    {
        var w = await WorldAsync();
        await Save(w,
            new User { TenantId = w.Tenant, FullName = "Bekleyen Kişi", Email = $"{Guid.NewGuid():N}@x.com", PasswordHash = "", IsActive = false },
            new User { TenantId = w.Tenant, FullName = "Ayrılan Kişi", Email = $"{Guid.NewGuid():N}@x.com", PasswordHash = "", IsActive = false, DeactivatedAt = DateTime.UtcNow });
        await Db(w, async db =>
        {
            var pending = await db.Users.SingleAsync(u => u.FullName == "Bekleyen Kişi");
            var left = await db.Users.SingleAsync(u => u.FullName == "Ayrılan Kişi");
            db.AddRange(new UserBranch { TenantId = w.Tenant, UserId = pending.Id, BranchId = w.A },
                new UserBranch { TenantId = w.Tenant, UserId = left.Id, BranchId = w.A });
            return await db.SaveChangesAsync();
        });

        var audience = await Send(w, "mudur", new AnnouncementAudienceQuery(w.A, null, null));
        Assert.Contains("Bekleyen Kişi", audience.Unreached);
        Assert.DoesNotContain("Ayrılan Kişi", audience.Unreached);
        Assert.DoesNotContain("Ayrılan Kişi", audience.Names);
        Assert.Contains("elif", audience.Names);
        Assert.DoesNotContain("mudur", audience.Names);
    }

    // 18. Silme: kişi silinince alıcı satırları gider; duyuru silinince de gider.
    [PostgresFact]
    public async Task C18_Silinen_Kisi_Ve_Duyuru_Alicilari_Gider()
    {
        var w = await WorldAsync();
        var id = await Announce(w, "mudur", "Silinecek", w.A);
        Assert.Contains(w.Id["elif"], await Db(w, db => db.AnnouncementRecipients.Where(r => r.AnnouncementId == id).Select(r => r.UserId).ToListAsync()));

        await Send(w, "sahip", new DeactivateStaffCommand(w.Id["elif"]));
        await Send(w, "sahip", new EraseStaffCommand(w.Id["elif"]));
        Assert.DoesNotContain(w.Id["elif"], await Db(w, db => db.AnnouncementRecipients.Where(r => r.AnnouncementId == id).Select(r => r.UserId).ToListAsync()));

        await Send(w, "sahip", new DeleteAnnouncementCommand(id));
        Assert.Empty(await Db(w, db => db.AnnouncementRecipients.Where(r => r.AnnouncementId == id).ToListAsync()));
    }
}
