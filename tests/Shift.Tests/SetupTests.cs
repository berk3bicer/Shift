using Microsoft.EntityFrameworkCore;
using Shift.Application.Common;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;
using Shift.Application.Features.Auth.Login;
using Shift.Application.Features.ScheduleTemplates;
using Shift.Application.Features.Setup;
using Shift.Application.Features.Staff.Bulk;
using Shift.Application.Features.Staff.Create;
using Shift.Domain.Entities;
using Shift.Infrastructure.Persistence;
using ShiftEntity = Shift.Domain.Entities.Shift;

namespace Shift.Tests;

// Kolay kurulum: listeden davet, ihtiyaçtan hafta kurma ve ana sayfadaki başlangıç kartı.
public class SetupTests
{
    private readonly string _dbName = Guid.NewGuid().ToString();
    private readonly FakeCurrentUserProvider _cu = new();
    private readonly FakeEmailSender _mail = new();
    private readonly FakeTenantProvider _tp = new();
    private ShiftDbContext _db = null!;
    private Guid _branch, _barista, _kasiyer;

    private ShiftDbContext Open(Guid tenant) => new(
        new DbContextOptionsBuilder<ShiftDbContext>().UseInMemoryDatabase(_dbName).Options,
        new FakeTenantProvider { CurrentTenantId = tenant });

    private async Task SetupAsync()
    {
        var tenant = new Tenant { Name = "Kafe" };
        _tp.CurrentTenantId = tenant.Id;
        _db = Open(tenant.Id);
        var branch = new Branch { Name = "Merkez" };
        var (barista, kasiyer) = (new Position { Name = "Barista" }, new Position { Name = "Kasiyer", IsActive = false });
        var owner = new User { FullName = "Sahip", Email = "sahip@kafe.com", PasswordHash = "x", IsActive = true };
        var ownerRole = new Role { Type = RoleType.Owner, Name = "Sahip" };
        _db.AddRange(tenant, branch, barista, kasiyer, owner, ownerRole, new Role { Type = RoleType.Staff, Name = "Personel" });
        _db.UserRoles.Add(new UserRole { UserId = owner.Id, RoleId = ownerRole.Id });
        await _db.SaveChangesAsync();
        (_branch, _barista, _kasiyer) = (branch.Id, barista.Id, kasiyer.Id);
        _cu.CurrentUserId = owner.Id;
    }

    private InvitationService Invites(IEmailSender? mail = null) => new(_db, mail ?? _mail, new AppUrlOptions("http://localhost:3000"));
    private Task<IReadOnlyList<StaffRowResult>> Invite(params StaffRow[] rows) => InviteWith(null, rows);
    private Task<IReadOnlyList<StaffRowResult>> InviteWith(IEmailSender? mail, params StaffRow[] rows)
        => new InviteStaffListHandler(_db, Invites(mail)).Handle(new InviteStaffListCommand(_branch, rows), default);

    [Fact]
    public async Task Hatali_Satir_Digerlerini_Durdurmaz_Nedeni_Doner()
    {
        await SetupAsync();
        var other = Open(Guid.NewGuid());
        other.Users.Add(new User { FullName = "Yabancı", Email = "Baska@Yer.com", PasswordHash = "x" });
        await other.SaveChangesAsync();

        var r = await Invite(
            new(" Ayşe Yılmaz ", " Ayse@Kafe.com ", "BARİSTA"),
            new("Can", "can@kafe.com", null),
            new("", "yok@kafe.com", null),
            new("Elif", null, null),
            new("Elif", "elif@kafe", null),
            new("Elif", "élif şahin@kafe.com", null),
            new("Ayşe 2", "AYSE@kafe.com", null),
            new("Sahip", "SAHIP@kafe.com", null),
            new("Yabancı", "baska@yer.com", null),
            new("Deniz", "deniz@kafe.com", "kasiyer"));

        Assert.Equal([StaffRowOutcome.Invited, StaffRowOutcome.Invited, StaffRowOutcome.Rejected, StaffRowOutcome.Added,
            .. Enumerable.Repeat(StaffRowOutcome.Rejected, 6)], r.Select(x => x.Outcome));
        Assert.Equal(["Ad soyad eksik.", null, "E-posta geçersiz.", "E-posta geçersiz.", "Bu e-posta listede iki kez var.",
            "Zaten ekipte.", "Bu e-posta başka bir hesapta kullanılıyor.", "Kasiyer pozisyonu kapalı. Başka bir pozisyon seç."], r.Skip(2).Select(x => x.Message));

        var ayse = await _db.Users.SingleAsync(u => u.Email == "ayse@kafe.com");
        Assert.Equal(("Ayşe Yılmaz", _barista, false, ""), (ayse.FullName, ayse.PositionId!.Value, ayse.IsActive, ayse.PasswordHash));
        Assert.Equal(RoleType.Staff, (await _db.UserRoles.Include(x => x.Role).SingleAsync(x => x.UserId == ayse.Id)).Role.Type);
        Assert.Equal(_branch, (await _db.UserBranches.SingleAsync(x => x.UserId == ayse.Id)).BranchId);
        Assert.Equal(["ayse@kafe.com", "can@kafe.com"], _mail.Sent.Select(m => m.To));
        Assert.Equal(2, await _db.OneTimeTokens.CountAsync());
        Assert.Equal(2, await _db.Positions.CountAsync());   // var olan pozisyon yeniden açılmadı
    }

    [Fact]
    public async Task Yeni_Pozisyon_Bir_Kez_Acilir_Renk_Alir()
    {
        await SetupAsync();
        await Invite(new("A", "a@kafe.com", "Vitrin Ustası"), new("B", "b@kafe.com", "vitrin ustası"));
        var p = await _db.Positions.SingleAsync(x => x.Name == "Vitrin Ustası");
        Assert.NotNull(p.ColorCode);
        Assert.Equal(2, await _db.Users.CountAsync(u => u.PositionId == p.Id));
    }

    [Fact]
    public async Task Gitmeyen_Eposta_Kisiyi_Ve_Digerlerini_Dusurmez()
    {
        await SetupAsync();
        var r = await InviteWith(new BrokenFor("a@kafe.com", _mail), new("A", "a@kafe.com", null), new("B", "b@kafe.com", null));
        Assert.Equal([StaffRowOutcome.MailFailed, StaffRowOutcome.Invited], r.Select(x => x.Outcome));
        Assert.Equal(3, await _db.Users.CountAsync());
        Assert.Equal("b@kafe.com", Assert.Single(_mail.Sent).To);
    }

    private sealed class BrokenFor(string address, IEmailSender inner) : IEmailSender
    {
        public Task SendAsync(string toEmail, string subject, EmailContent body, CancellationToken ct)
            => toEmail == address ? throw new IOException("smtp") : inner.SendAsync(toEmail, subject, body, ct);
    }

    [Fact]
    public async Task Bekleyen_Davet_Siniri_Ve_Satir_Siniri()
    {
        await SetupAsync();
        for (var i = 0; i < InviteStaffListHandler.MaxPending; i++) _db.Users.Add(new User { FullName = "x", Email = $"x{i}@kafe.com", PasswordHash = "", IsActive = false });
        await _db.SaveChangesAsync();
        await Assert.ThrowsAsync<InvalidOperationException>(() => Invite(new StaffRow("A", "a@kafe.com", null)));

        var v = new InviteStaffListValidator();
        Assert.False(v.Validate(new InviteStaffListCommand(_branch, [])).IsValid);
        Assert.False(v.Validate(new InviteStaffListCommand(_branch, null!)).IsValid);
        Assert.True(v.Validate(new InviteStaffListCommand(_branch, Enumerable.Repeat(new StaffRow("A", "a@b.co", null), 50).ToList())).IsValid);
        Assert.False(v.Validate(new InviteStaffListCommand(_branch, Enumerable.Repeat(new StaffRow("A", "a@b.co", null), 51).ToList())).IsValid);
    }

    [Fact]
    public async Task Eposta_Harf_Buyuklugune_Bakmaz()
    {
        await SetupAsync();
        // Eski kayıt karışık harfli kalmış olabilir.
        _db.Users.Add(new User { FullName = "Eski", Email = "Eski@Kafe.com", PasswordHash = BCrypt.Net.BCrypt.HashPassword("Parola123"), IsActive = true });
        await _db.SaveChangesAsync();
        var login = new LoginHandler(_db, new FakeJwtTokenGenerator());
        Assert.NotNull(await login.Handle(new LoginCommand(" eski@kafe.COM ", "Parola123"), default));

        var create = new CreateStaffHandler(_db, Invites());
        await Assert.ThrowsAsync<InvalidOperationException>(() => create.Handle(new CreateStaffCommand("E", "ESKI@kafe.com", RoleType.Staff, [_branch], null), default));
        var id = (await create.Handle(new CreateStaffCommand("Yeni", "Yeni@Kafe.com", RoleType.Staff, [_branch], null), default)).UserId;
        Assert.Equal("yeni@kafe.com", (await _db.Users.FindAsync(id))!.Email);
    }

    // ── İhtiyaçtan hafta kurma ──

    private static DateOnly Monday(int weeks)
    {
        var today = DateOnly.FromDateTime(BusinessTime.Now());
        return today.AddDays(-(((int)today.DayOfWeek + 6) % 7) + 7 * weeks);
    }

    private Task<FillResult> Plan(DateOnly week, params PlanItem[] items)
        => new PlanWeekHandler(_db, new ShiftRuleChecker(_db), _cu).Handle(new PlanWeekCommand(_branch, week, "İlk hafta", items), default);

    [Fact]
    public async Task Hafta_Kisisiz_Taslak_Acilir_Ve_Sablon_Olur()
    {
        await SetupAsync();
        var r = await Plan(Monday(1), new PlanItem(0, new(8, 0), 480, _barista, 2), new PlanItem(6, new(18, 0), 480, _barista, 1));
        Assert.Equal((3, 0), (r.Copied, r.Skipped));
        var shifts = await _db.Shifts.OrderBy(s => s.StartTime).ToListAsync();
        Assert.All(shifts, s => Assert.Equal((null, ShiftStatus.Draft), (s.UserId, s.Status)));
        var sunday = Monday(1).AddDays(6).ToDateTime(new TimeOnly(18, 0), DateTimeKind.Utc);
        Assert.Equal((sunday, sunday.AddHours(8)), (shifts[2].StartTime, shifts[2].EndTime));   // ertesi güne taşar

        // Aynısı yeniden kurulursa vardiya çoğalmaz, şablon adı çakışmaz.
        var again = await Plan(Monday(1), new PlanItem(0, new(8, 0), 480, _barista, 2), new PlanItem(6, new(18, 0), 480, _barista, 1));
        Assert.Equal((0, 3), (again.Copied, again.Skipped));
        Assert.Equal(["İlk hafta", "İlk hafta 2"], (await _db.ScheduleTemplates.Select(t => t.Name).ToListAsync()).Order());
        Assert.Equal(6, await _db.ScheduleTemplateItems.CountAsync());
    }

    [Fact]
    public async Task Gecmis_Gune_Vardiya_Acilmaz_Kapali_Pozisyon_Reddedilir()
    {
        await SetupAsync();
        var every = Enumerable.Range(0, 7).Select(d => new PlanItem(d, new(9, 0), 480, _barista, 1)).ToArray();
        await Assert.ThrowsAsync<InvalidOperationException>(() => Plan(Monday(-1), every));
        var r = await Plan(Monday(0), every);
        var today = DateOnly.FromDateTime(BusinessTime.Now());
        Assert.Equal(7 - (today.DayNumber - Monday(0).DayNumber), r.Copied);
        Assert.Equal(7, await _db.ScheduleTemplateItems.CountAsync());   // şablonda bütün günler durur
        await Assert.ThrowsAsync<InvalidOperationException>(() => Plan(Monday(1), new PlanItem(0, new(9, 0), 480, _kasiyer, 1)));
    }

    [Fact]
    public void Hafta_Plani_Sinirlari()
    {
        var v = new PlanWeekValidator();
        PlanWeekCommand C(params PlanItem[] i) => new(Guid.NewGuid(), new DateOnly(2027, 3, 1), "Ad", i);
        PlanItem I(int day = 0, int min = 480, int count = 1) => new(day, new(9, 0), min, Guid.NewGuid(), count);
        Assert.True(v.Validate(C(I())).IsValid);
        Assert.All([C(), C(I(day: 7)), C(I(min: 0)), C(I(min: 961)), C(I(count: 0)), C(I(count: 21)),
            C(Enumerable.Range(0, 16).Select(_ => I(count: 20)).ToArray()), C(I()) with { WeekStart = new DateOnly(2027, 3, 2) }, C(I()) with { Items = null! }],
            c => Assert.False(v.Validate(c).IsValid));
    }

    // ── Başlangıç kartı ──

    [Fact]
    public async Task Kart_Adimlari_Gercek_Kayitlardan_Okur_Bitince_Kaybolur()
    {
        await SetupAsync();
        Task<SetupGuideDto> Guide() => new SetupGuideHandlers(_db, _tp, _cu).Handle(new SetupGuideQuery(), default);
        Assert.Equal(new SetupGuideDto(true, false, false, false, false, false, null, "08:00", "22:00"), await Guide());

        await Invite(new StaffRow("Ayşe", "ayse@kafe.com", "Barista"));
        _db.Checklists.Add(new Checklist { Name = "Açılış" });
        await Plan(Monday(1), new PlanItem(2, new(9, 0), 480, _barista, 1));
        Assert.Equal(new SetupGuideDto(true, true, true, true, false, false, Monday(1), "08:00", "22:00"), await Guide());

        (await _db.Shifts.SingleAsync()).Status = ShiftStatus.Published;
        await _db.SaveChangesAsync();
        Assert.Equal(new SetupGuideDto(true, true, true, true, true, false, null, "08:00", "22:00"), await Guide());

        _db.TimeClocks.Add(new TimeClock { BranchId = _branch, UserId = _cu.CurrentUserId!.Value, CheckInTime = BusinessTime.Now() });
        await _db.SaveChangesAsync();
        Assert.False((await Guide()).Show);
    }

    [Fact]
    public async Task Kart_Kapatilinca_Ya_Da_Salt_Okunurken_Gorunmez()
    {
        await SetupAsync();
        var h = new SetupGuideHandlers(_db, _tp, _cu);
        var tenant = await _db.Tenants.SingleAsync(t => t.Id == _tp.CurrentTenantId);
        tenant.TrialEndsAt = DateTime.UtcNow.AddDays(-1);
        await _db.SaveChangesAsync();
        Assert.False((await h.Handle(new SetupGuideQuery(), default)).Show);
        tenant.TrialEndsAt = DateTime.UtcNow.AddDays(9);
        await _db.SaveChangesAsync();
        Assert.True((await h.Handle(new SetupGuideQuery(), default)).Show);
        await h.Handle(new CloseSetupGuideCommand(), default);
        Assert.False((await h.Handle(new SetupGuideQuery(), default)).Show);
    }
}
