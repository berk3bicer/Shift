using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Services;
using Shift.Application.Features.ShiftNotes.Create;
using Shift.Application.Features.ShiftNotes.List;
using Shift.Application.Features.ShiftNotes.Read;
using Shift.Application.Features.ShiftNotes.Resolve;
using Shift.Application.Features.ShiftNotes.Subjects;
using Shift.Application.Features.ShiftNotes.Summary;
using Shift.Application.Features.Tasks.Create;
using Shift.Domain.Entities;
using Shift.Infrastructure.Persistence;
using ShiftEntity = Shift.Domain.Entities.Shift;

namespace Shift.Tests;

// Vardiya defteri: başlıklar, hallolana kadar açık kalan arıza/ürün, "okudum", nottan görev, arama, gün özeti.
public class ShiftNoteBookTests
{
    private readonly Guid _t = Guid.NewGuid();
    private readonly DateOnly _today = DateOnly.FromDateTime(BusinessTime.Now());
    private ShiftDbContext _db = null!;
    private Guid _branch, _other, _ayse, _can, _lead, _manager, _position;

    private async Task SetupAsync()
    {
        _db = new ShiftDbContext(
            new DbContextOptionsBuilder<ShiftDbContext>().UseInMemoryDatabase(Guid.NewGuid().ToString()).Options,
            new FakeTenantProvider { CurrentTenantId = _t });
        var (a, b) = (new Branch { TenantId = _t, Name = "Kadıköy" }, new Branch { TenantId = _t, Name = "Moda" });
        var pos = new Position { TenantId = _t, Name = "Bar" };
        User U(string n) => new() { TenantId = _t, FullName = n, Email = n + "@x.com", PasswordHash = "x", PositionId = pos.Id };
        var (ayse, can, lead, manager) = (U("Ayşe"), U("Can"), U("Lale"), U("Müdür"));
        var roles = new[] { RoleType.Staff, RoleType.Staff, RoleType.AssistantManager, RoleType.Manager }
            .Select(r => new Role { Type = r, Name = r.ToString() }).ToArray();
        _db.AddRange(a, b, pos);
        foreach (var (u, r) in new[] { ayse, can, lead, manager }.Zip(roles))
            _db.AddRange(u, r, new UserRole { TenantId = _t, UserId = u.Id, RoleId = r.Id }, new UserBranch { TenantId = _t, UserId = u.Id, BranchId = a.Id });
        await _db.SaveChangesAsync();
        (_branch, _other, _ayse, _can, _lead, _manager, _position) = (a.Id, b.Id, ayse.Id, can.Id, lead.Id, manager.Id, pos.Id);
    }

    private FakeCurrentUserProvider As(Guid u) => new() { CurrentUserId = u };
    private async Task<Guid> Write(string? text, NoteCategory c = NoteCategory.Handover, string? subject = null, bool secret = false, Guid? by = null, DateOnly? day = null, Guid? branch = null)
        => (await new CreateShiftNoteHandler(_db, As(by ?? _ayse)).Handle(
            new CreateShiftNoteCommand(branch ?? _branch, day ?? _today, text, c, subject, secret), default)).NoteId;
    private async Task<List<ShiftNoteDto>> List(Guid by, NoteCategory? c = null, string? search = null, string? subject = null, bool open = false)
        => [.. await new ListShiftNotesHandler(_db, As(by)).Handle(new ListShiftNotesQuery(_branch, null, null, c, search, subject, open), default)];
    private Task Read(Guid by, params Guid[] ids) => new ReadShiftNotesHandler(_db, As(by)).Handle(new ReadShiftNotesCommand(_branch, [.. ids]), default);
    private Task Resolve(Guid by, Guid id, bool on = true) => new ResolveShiftNoteHandler(_db, As(by)).Handle(new ResolveShiftNoteCommand(id, on), default);
    private Task<DaySummaryDto> Summary(DateOnly? day = null) => new DaySummaryHandler(_db).Handle(new DaySummaryQuery(_branch, day ?? _today), default);

    [Theory]
    [InlineData("Karamel  Şurubu ", "karamel surubu")]
    [InlineData("IŞIK İçi", "isik ici")]
    [InlineData("ÖĞÜTÜCÜ", "ogutucu")]
    [InlineData(null, "")]
    public void Turkce_Arama_Metni(string? text, string expected) => Assert.Equal(expected, SearchText.Fold(text));

    [Theory]
    [InlineData(NoteCategory.Handover, null, null, false)]
    [InlineData(NoteCategory.Handover, "Kasa sayıldı", null, true)]
    [InlineData(NoteCategory.Supply, null, "Yulaf sütü", true)]     // ürün adı yeter
    [InlineData(NoteCategory.Equipment, "", "Öğütücü", true)]
    [InlineData(NoteCategory.Customer, "", "Öğütücü", false)]
    [InlineData((NoteCategory)9, "x", null, false)]
    public void Not_Ne_Zaman_Gecerli(NoteCategory c, string? text, string? subject, bool ok)
        => Assert.Equal(ok, new CreateShiftNoteValidator().Validate(new CreateShiftNoteCommand(Guid.NewGuid(), null, text, c, subject)).IsValid);

    [Fact]
    public async Task Ariza_Ve_Biten_Urun_Halloldu_Denene_Kadar_Acik_Kalir()
    {
        await SetupAsync();
        var broken = await Write("Takılıyor", NoteCategory.Equipment, " Öğütücü ", day: _today.AddDays(-20));
        await Write(null, NoteCategory.Supply, "Yulaf sütü");
        await Write("Kasa sayıldı", subject: "yok sayılır");
        Assert.Equal(["Yulaf sütü", "Öğütücü"], (await List(_can, open: true)).Select(n => n.Subject));
        Assert.Null((await List(_can, NoteCategory.Handover)).Single().Subject);

        await Resolve(_can, broken);
        await Resolve(_ayse, broken);   // ilk işaretleyen kalır
        var dto = (await List(_ayse, NoteCategory.Equipment)).Single();
        Assert.Equal("Can", dto.ResolvedByName);
        Assert.NotNull(dto.ResolvedAt);
        Assert.Single(await List(_can, open: true));

        await Resolve(_ayse, broken, false);
        Assert.Equal(2, (await List(_can, open: true)).Count);
        Assert.Null((await List(_can, NoteCategory.Equipment)).Single().ResolvedByName);
    }

    [Fact]
    public async Task Devir_Notu_Halloldu_Denmez()
    {
        await SetupAsync();
        var id = await Write("Kasa sayıldı");
        await Assert.ThrowsAsync<InvalidOperationException>(() => Resolve(_ayse, id));
        await Assert.ThrowsAsync<InvalidOperationException>(() => Resolve(_ayse, Guid.NewGuid()));
    }

    [Fact]
    public async Task Yoneticilere_Ozel_Notu_Yalniz_Yazan_Ve_Yonetici_Gorur()
    {
        await SetupAsync();
        var id = await Write("Can kasada tartıştı", NoteCategory.Incident, secret: true);
        await Write(null, NoteCategory.Equipment, "Gizli dolap", secret: true);
        Assert.Equal(2, (await List(_ayse)).Count);
        Assert.Equal(2, (await List(_manager)).Count);
        Assert.Empty(await List(_can));
        Assert.Empty(await List(_lead));
        Assert.Empty(await List(_can, search: "kasada"));
        Assert.Empty(await List(_can, open: true));
        Assert.Empty(await new NoteSubjectsHandler(_db, As(_can)).Handle(new NoteSubjectsQuery(_branch, NoteCategory.Equipment), default));
        await Read(_can, id);
        Assert.Empty(await _db.ShiftNoteReads.ToListAsync());

        var notice = (await _db.Notifications.Where(n => n.RelatedEntityId == id).ToListAsync()).Single();
        Assert.Equal(_manager, notice.UserId);
        Assert.DoesNotContain("tartıştı", notice.Message);
        Assert.Contains("Olay, yöneticilere özel", notice.Message);
    }

    [Fact]
    public async Task Bildirimde_Baslik_Ve_Urun_Yazar()
    {
        await SetupAsync();
        await Write(null, NoteCategory.Supply, "Yulaf sütü");
        await Write("Öğleden sonra teslim alınacak", NoteCategory.Supply, "Çekirdek");
        await Write("Kasa sayıldı");
        var all = (await _db.Notifications.ToListAsync()).Select(n => n.Message).ToList();
        Assert.Contains("Ayşe vardiya defterine not yazdı: Biten ürün, Yulaf sütü", all);
        Assert.Contains("Ayşe vardiya defterine not yazdı: Biten ürün, Çekirdek. Öğleden sonra teslim alınacak", all);
        Assert.Contains("Ayşe vardiya defterine not yazdı: Kasa sayıldı", all);
    }

    [Fact]
    public async Task Okudum_Bir_Kez_Yazilir_Kendi_Notu_Ve_Baska_Sube_Sayilmaz()
    {
        await SetupAsync();
        var id = await Write("Kasa sayıldı");
        var elsewhere = await Write("Moda notu", branch: _other);
        Assert.False((await List(_can)).Single().ReadByMe);
        Assert.True((await List(_ayse)).Single().ReadByMe);
        await Read(_can, id, elsewhere, Guid.NewGuid());
        await Read(_can, id);
        await Read(_ayse, id);
        await Read(_lead, id);
        Assert.Equal(2, await _db.ShiftNoteReads.CountAsync());
        var mine = (await List(_can)).Single();
        Assert.True(mine.ReadByMe);
        Assert.Empty(mine.Readers);                                          // kimlerin okuduğunu personel görmez
        Assert.Equal(["Can", "Lale"], (await List(_ayse)).Single().Readers);  // yazan görür
        Assert.Equal(["Can", "Lale"], (await List(_manager)).Single().Readers);
        Assert.False(new ReadShiftNotesValidator().Validate(new ReadShiftNotesCommand(_branch, [])).IsValid);
        Assert.False(new ReadShiftNotesValidator().Validate(new ReadShiftNotesCommand(_branch, null!)).IsValid);
    }

    [Fact]
    public async Task Nottan_Gorev_Bir_Kez_Acilir_Gorev_Bitince_Not_Acik_Sayilmaz()
    {
        await SetupAsync();
        var id = await Write(null, NoteCategory.Supply, "Yulaf sütü");
        Task<CreateTaskResult> Open(Guid note, Guid? branch = null) => new CreateTaskHandler(_db, As(_manager)).Handle(
            new CreateTaskCommand(branch ?? _branch, "Yulaf sütü siparişi", null, new DateTime(2026, 12, 23, 0, 0, 0, DateTimeKind.Utc),
                TaskPriority.Medium, TaskCategory.Supply, _can, null, note), default);

        await Assert.ThrowsAsync<InvalidOperationException>(() => Open(id, _other));
        await Assert.ThrowsAsync<InvalidOperationException>(() => Open(Guid.NewGuid()));
        Assert.Empty(await _db.Tasks.ToListAsync());
        var task = await Open(id);
        await Assert.ThrowsAsync<InvalidOperationException>(() => Open(id));
        var dto = (await List(_ayse, open: true)).Single().Task!;
        Assert.Equal((task.TaskId, 0, "Can", 23), (dto.Id, dto.Status, dto.Assignee, dto.DueDate!.Value.Day));

        (await _db.Tasks.SingleAsync()).Status = TaskItemStatus.Done;
        await _db.SaveChangesAsync();
        Assert.Empty(await List(_ayse, open: true));
        Assert.False((await new NoteSubjectsHandler(_db, As(_ayse)).Handle(new NoteSubjectsQuery(_branch, NoteCategory.Supply), default)).Single().IsOpen);
    }

    [Fact]
    public async Task Arama_Ve_Cihaz_Gecmisi_Yazim_Farkina_Takilmaz()
    {
        await SetupAsync();
        await Write("Takılıyor", NoteCategory.Equipment, "Öğütücü", day: _today.AddDays(-40));
        await Write("Yine durdu", NoteCategory.Equipment, "ogutucu ", by: _can);
        await Write("Sızdırıyor", NoteCategory.Equipment, "Buz makinesi");
        Assert.Equal(2, (await List(_ayse, search: "OGUTUCU")).Count);
        Assert.Single(await List(_ayse, search: "öğütücü durdu"));
        Assert.Single(await List(_manager, search: "can"));                       // yazana göre de bulunur
        Assert.Empty(await List(_ayse, search: "fırın"));
        Assert.Equal(2, (await List(_ayse, subject: "ÖĞÜTÜCÜ")).Count);
        Assert.Empty(await List(_ayse, subject: "öğüt"));                          // cihaz adı tam eşleşir

        var subjects = await new NoteSubjectsHandler(_db, As(_ayse)).Handle(new NoteSubjectsQuery(_branch, NoteCategory.Equipment), default);
        Assert.Equal([("Öğütücü", 2), ("Buz makinesi", 1)], subjects.Select(s => (s.Subject, s.Count)));
        Assert.Equal((_today, true), (subjects[0].LastDate, subjects[0].IsOpen));
    }

    // ── Gün özeti (dün üzerinden; saat kaç olursa olsun aynı sonuç) ──
    private async Task<ShiftEntity> Plan(Guid? user, int from, int to, ShiftStatus status = ShiftStatus.Published, int day = -1)
    {
        var d = _today.AddDays(day).ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc);
        var s = new ShiftEntity { TenantId = _t, BranchId = _branch, PositionId = _position, UserId = user, Status = status, StartTime = d.AddHours(from), EndTime = d.AddHours(to) };
        _db.Shifts.Add(s);
        await _db.SaveChangesAsync();
        return s;
    }
    private async Task Clock(Guid user, DateTime at, double? hours, ShiftEntity? s = null, bool late = false, bool approved = false)
    {
        _db.TimeClocks.Add(new TimeClock { TenantId = _t, UserId = user, BranchId = _branch, CheckInTime = at,
            CheckOutTime = hours is { } h ? at.AddHours(h) : null, ShiftId = s?.Id, IsLate = late, LateApproved = approved });
        await _db.SaveChangesAsync();
    }

    [Fact]
    public async Task Gun_Ozeti_Kayitlardan_Cikar()
    {
        await SetupAsync();
        var yesterday = _today.AddDays(-1);
        var a = await Plan(_ayse, 9, 17);
        var c = await Plan(_can, 9, 17);
        var l = await Plan(_lead, 10, 14);
        await Plan(_manager, 9, 17);                       // izinli
        await Plan(null, 12, 16);                          // boş vardiya
        await Plan(_ayse, 18, 22, ShiftStatus.Draft);      // taslak sayılmaz
        await Clock(_ayse, a.StartTime.AddMinutes(23), 7.5, a, late: true);
        await Clock(_lead, l.StartTime, null, l);          // çıkış yapmamış
        _db.TimeOffRequests.Add(new TimeOffRequest { TenantId = _t, UserId = _manager, StartDate = yesterday, EndDate = yesterday, Status = TimeOffStatus.Approved });
        _db.Tasks.Add(new TaskItem { TenantId = _t, BranchId = _branch, Title = "x", Status = TaskItemStatus.Done, CompletedAt = a.StartTime });
        _db.Tasks.Add(new TaskItem { TenantId = _t, BranchId = _branch, Title = "y", Status = TaskItemStatus.Done, CompletedAt = a.StartTime.AddDays(1) });
        _db.ChecklistRuns.Add(new ChecklistRun { TenantId = _t, BranchId = _branch, RunDate = yesterday, ChecklistName = "Kapanış", ChecklistId = Guid.NewGuid() });
        _db.ChecklistRuns.Add(new ChecklistRun { TenantId = _t, BranchId = _branch, RunDate = yesterday, ChecklistName = "Açılış", ChecklistId = Guid.NewGuid(), CompletedAt = a.StartTime });
        await _db.SaveChangesAsync();

        var s = await Summary(yesterday);
        Assert.Equal((4, 1, 28.0, true, 7.5, 0), (s.ShiftCount, s.OpenShiftCount, s.PlannedHours, s.HasClock, s.WorkedHours, s.InsideCount));
        Assert.Equal(new LateDto("Ayşe", 23), s.Late.Single());
        Assert.Equal(["Can"], s.NotClockedIn);
        Assert.Equal(["Lale"], s.NotClockedOut);
        Assert.Equal((1, 2, 1), (s.ChecklistDone, s.ChecklistTotal, s.TasksDone));
        Assert.Equal(["Kapanış"], s.UnfinishedChecklists);
    }

    [Fact]
    public async Task Puantaj_Kullanilan_Subede_Hic_Girisin_Olmadigi_Gunde_Gelmeyen_Yazilir()
    {
        await SetupAsync();
        var a = await Plan(_ayse, 9, 17);
        await Clock(_can, a.StartTime.AddDays(-10), 7);   // puantaj son 30 günde kullanılmış

        var s = await Summary(_today.AddDays(-1));

        Assert.False(s.HasClock);
        Assert.Equal(["Ayşe"], s.NotClockedIn);
    }

    [Fact]
    public async Task Hic_Giris_Kaydi_Yoksa_Kimse_Gelmedi_Sayilmaz_Onayli_Gec_Kalma_Yazilmaz()
    {
        await SetupAsync();
        var a = await Plan(_ayse, 9, 17);
        await Plan(_can, 9, 17);
        var empty = await Summary(_today.AddDays(-1));
        Assert.False(empty.HasClock);
        Assert.Empty(empty.NotClockedIn);
        await Clock(_ayse, a.StartTime.AddMinutes(40), 7, a, late: true, approved: true);
        Assert.Empty((await Summary(_today.AddDays(-1))).Late);
    }

    [Fact]
    public async Task Gece_Yarisini_Gecen_Vardiya_Basladigi_Gune_Sayilir()
    {
        await SetupAsync();
        var night = await Plan(_ayse, 23, 29, day: -3);
        await Clock(_ayse, night.StartTime.AddMinutes(70), 4, night);   // 00:10'da giriş
        Assert.Equal((4.0, 0), ((await Summary(_today.AddDays(-3))).WorkedHours, (await Summary(_today.AddDays(-3))).NotClockedIn.Count));
        var next = await Summary(_today.AddDays(-2));
        Assert.Equal((false, 0.0), (next.HasClock, next.WorkedHours));
    }

    [Fact]
    public async Task Gunler_Sonra_Kapanan_Kayit_Toplami_Bozmaz_Duzeltilecek_Diye_Yazilir()
    {
        await SetupAsync();
        var d = _today.AddDays(-1).ToDateTime(new TimeOnly(9, 0), DateTimeKind.Utc);
        await Clock(_can, d, 4000);
        await Clock(_ayse, d, 8);
        var s = await Summary(_today.AddDays(-1));
        Assert.Equal(8.0, s.WorkedHours);
        Assert.Equal(["Can"], s.BrokenClocks);
    }

    [Fact]
    public async Task Bos_Gun_Ozeti()
    {
        await SetupAsync();
        var s = await Summary();
        Assert.Equal((0, 0, false, 0, 0), (s.ShiftCount, s.OpenShiftCount, s.HasClock, s.ChecklistTotal, s.TasksDone));
    }
}
