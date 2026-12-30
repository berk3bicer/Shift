using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Services;
using Shift.Application.Features.Staff.Erase;
using Shift.Application.Features.TimeClocks.Add;
using Shift.Application.Features.TimeClocks.Approve;
using Shift.Application.Features.TimeClocks.Breaks;
using Shift.Application.Features.TimeClocks.Correct;
using Shift.Application.Features.TimeClocks.Decide;
using Shift.Application.Features.TimeClocks.History;
using Shift.Application.Features.TimeClocks.List;
using Shift.Domain.Entities;
using Shift.Infrastructure.Persistence;

namespace Shift.Tests;

// Kaydın geçmişi: her yönetici değişikliği bir satır, eskisi ezilmez.
public class TimeClockHistoryTests
{
    private readonly Guid _t = Guid.NewGuid();
    private readonly string _store = Guid.NewGuid().ToString();
    private readonly ShiftDbContext _db;
    private readonly FakeCurrentUserProvider _cu = new();
    private readonly Dictionary<string, Guid> _id = new();
    private readonly Branch _branch;
    private readonly DateTime _day = BusinessTime.Now().Date.AddDays(-2);

    public TimeClockHistoryTests()
    {
        _db = Context(_t);
        var tenant = new Tenant { Id = _t, Name = "Kafe" };
        _branch = new Branch { TenantId = _t, Tenant = tenant, Name = "Merkez" };
        _db.AddRange(tenant, _branch, new OvertimeSettings { TenantId = _t });
        _db.AddRange(BreakType.Defaults(_t));
        foreach (var (name, type) in new[] { ("sahip", RoleType.Owner), ("mudur", RoleType.Manager), ("elif", RoleType.Staff) })
        {
            var role = new Role { Type = type, Name = name };
            var u = new User { TenantId = _t, FullName = name, Email = name + "@x.com", PasswordHash = "x", IsActive = true };
            _db.AddRange(role, u, new UserRole { TenantId = _t, UserId = u.Id, Role = role });
            if (type != RoleType.Owner) _db.Add(new UserBranch { TenantId = _t, UserId = u.Id, BranchId = _branch.Id });
            _id[name] = u.Id;
        }
        _db.SaveChanges();
    }

    private ShiftDbContext Context(Guid tenant) => new(new DbContextOptionsBuilder<ShiftDbContext>().UseInMemoryDatabase(_store).Options,
        new FakeTenantProvider { CurrentTenantId = tenant });
    private FakeCurrentUserProvider As(string who) { _cu.CurrentUserId = _id[who]; return _cu; }
    private DateTime At(int hour, int minute = 0) => DateTime.SpecifyKind(_day.AddHours(hour).AddMinutes(minute), DateTimeKind.Utc);

    private async Task<TimeClock> Record(Action<TimeClock>? set = null)
    {
        var t = new TimeClock { TenantId = _t, UserId = _id["elif"], BranchId = _branch.Id, CheckInTime = At(9), CheckOutTime = At(17), Method = ClockMethod.QR };
        set?.Invoke(t);
        _db.Add(t);
        await _db.SaveChangesAsync();
        return t;
    }

    private Task<IReadOnlyList<ClockChangeDto>> History(Guid id, ShiftDbContext? db = null)
        => new ClockHistoryHandler(db ?? _db).Handle(new(id), default);
    private async Task<List<TimeClockChangeKind>> Kinds(Guid id) => (await History(id)).Select(h => h.Kind).ToList();
    private Task Correct(TimeClock t, DateTime from, DateTime? to, string note)
        => new CorrectTimeClockHandler(_db, As("mudur")).Handle(new(t.Id, from, to, note), default);
    private Task Decide(TimeClock t, bool approve, string? note = null)
        => new DecideClockRequestHandler(_db, As("mudur")).Handle(new(t.Id, approve, note), default);
    private Task Approve(TimeClock t, bool late, bool early)
        => new ApproveTimeClockHandler(_db, As("mudur")).Handle(new(t.Id, late, early), default);

    [Fact]
    public async Task Art_Arda_Iki_Duzeltme_Ikisi_De_Durur()
    {
        var t = await Record();
        await Correct(t, At(9, 30), At(17), " ilk ");
        await Correct(t, At(9, 30), At(18), "ikinci");

        var h = await History(t.Id);
        Assert.Equal(2, h.Count);
        Assert.Equal((TimeClockChangeKind.Corrected, "mudur", "ikinci"), (h[0].Kind, h[0].ByName, h[0].Note));
        Assert.Equal((At(9, 30), At(17), At(9, 30), At(18)), (h[0].FromIn!.Value, h[0].FromOut!.Value, h[0].ToIn!.Value, h[0].ToOut!.Value));
        Assert.Equal((At(9), At(17), At(9, 30), At(17), "ilk"), (h[1].FromIn!.Value, h[1].FromOut!.Value, h[1].ToIn!.Value, h[1].ToOut!.Value, h[1].Note));
    }

    [Fact]
    public async Task Elle_Eklenen_Kayit_Gecmise_Yazilir_Ve_Liste_Isaretler()
    {
        var plain = await Record(x => { x.CheckInTime = At(1); x.CheckOutTime = At(2); });
        var id = await new AddTimeClockHandler(_db, As("mudur")).Handle(new(_id["elif"], _branch.Id, At(9), At(17), "Telefonu yoktu"), default);

        var h = Assert.Single(await History(id));
        Assert.Equal((TimeClockChangeKind.Added, At(9), At(17), "Telefonu yoktu"), (h.Kind, h.ToIn!.Value, h.ToOut!.Value, h.Note));
        var rows = await new ListTimeClocksHandler(_db, As("sahip")).Handle(new(false, _branch.Id, null, null), default);
        Assert.True(rows.Single(r => r.Id == id).HasHistory);
        Assert.False(rows.Single(r => r.Id == plain.Id).HasHistory);
    }

    [Fact]
    public async Task Reddedilen_Kaydin_Gecmisi_Okunur()
    {
        var t = await Record(x => { x.CheckInPending = true; x.Method = ClockMethod.Request; });
        await Decide(t, false, "Şubede değildi");
        var h = Assert.Single(await History(t.Id));
        Assert.Equal((TimeClockChangeKind.RequestRejected, "Şubede değildi"), (h.Kind, h.Note));
    }

    [Fact]
    public async Task Kodsuz_Onay_Ve_Gec_Cikis_Karari_Ayri_Satirdir()
    {
        var both = await Record(x => { x.CheckOutPending = true; x.LateLeaveFrom = At(16); });
        await Decide(both, false, "Fazla kalmadı");
        Assert.Equivalent(new[] { TimeClockChangeKind.RequestApproved, TimeClockChangeKind.LateLeaveRejected }, await Kinds(both.Id), strict: true);
        Assert.Equal("Fazla kalmadı", (await History(both.Id)).Single(h => h.Kind == TimeClockChangeKind.LateLeaveRejected).Note);

        var late = await Record(x => { x.CheckInTime = At(1); x.CheckOutTime = At(3); x.LateLeaveFrom = At(2); });
        await Decide(late, true);
        Assert.Equal([TimeClockChangeKind.LateLeaveApproved], await Kinds(late.Id));
    }

    [Fact]
    public async Task Yalniz_Degisen_Onay_Yazilir()
    {
        var t = await Record();
        await Approve(t, false, false);
        Assert.Empty(await History(t.Id));
        await Approve(t, true, false);
        await Approve(t, true, false); // aynısı
        await Approve(t, true, true);
        await Approve(t, false, false);
        Assert.Equal([TimeClockChangeKind.ApprovalRemoved, TimeClockChangeKind.EarlyOutApproved, TimeClockChangeKind.LateInApproved], await Kinds(t.Id));
    }

    [Fact]
    public async Task Mola_Ekleme_Duzeltme_Ve_Silme_Mola_Saatleriyle_Yazilir()
    {
        var t = await Record();
        var type = (await _db.BreakTypes.FirstAsync()).Id;
        var handler = new SaveClockBreakHandler(_db, As("mudur"));
        var id = await handler.Handle(new(t.Id, null, At(12), At(12, 30), "eklendi", BreakTypeId: type), default);
        await handler.Handle(new(null, id, At(13), At(13, 30), "kaydı"), default);
        await new DeleteClockBreakHandler(_db, As("mudur")).Handle(new(id, "yanlış"), default);

        var h = await History(t.Id);
        Assert.Equal([TimeClockChangeKind.BreakDeleted, TimeClockChangeKind.BreakCorrected, TimeClockChangeKind.BreakAdded], h.Select(x => x.Kind));
        Assert.Equal((At(13), At(13, 30), "yanlış"), (h[0].FromIn!.Value, h[0].FromOut!.Value, h[0].Note));
        Assert.Equal((At(12), At(13)), (h[1].FromIn!.Value, h[1].ToIn!.Value));
        Assert.Equal((null, At(12), At(12, 30)), (h[2].FromIn, h[2].ToIn!.Value, h[2].ToOut!.Value));
    }

    [Fact]
    public async Task Baska_Isletme_Okuyamaz()
    {
        var t = await Record();
        await Correct(t, At(10), At(17), "x");
        var other = Context(Guid.NewGuid());
        await Assert.ThrowsAsync<KeyNotFoundException>(() => History(t.Id, other));
        Assert.Empty(await other.TimeClockChanges.ToListAsync());
    }

    [Fact]
    public async Task Kisi_Silinince_Nedenler_Gider_Satirlar_Kalir()
    {
        var t = await Record();
        await Correct(t, At(10), At(17), "Hastaydı");
        (await _db.Users.SingleAsync(u => u.Id == _id["elif"])).IsActive = false;
        await _db.SaveChangesAsync();

        await new EraseStaffHandler(_db, As("sahip")).Handle(new(_id["elif"]), default);

        var h = Assert.Single(await History(t.Id));
        Assert.Null(h.Note);
        Assert.Equal((At(9), At(10)), (h.FromIn!.Value, h.ToIn!.Value));
    }
}
