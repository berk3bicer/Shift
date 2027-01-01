using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Authorization;
using Shift.Application.Common.Exceptions;
using Shift.Application.Common.Services;
using Shift.Application.Features.Stock;
using Shift.Domain.Entities;
using Shift.Infrastructure.Persistence;

namespace Shift.Tests;

// Stok ve sipariş: durum ve öneri hesabı, sayım, fire, siparişin yolu, defterle bağ, şube sınırı.
public class StockTests
{
    private readonly Guid _t = Guid.NewGuid();
    private ShiftDbContext _db = null!;
    private Guid _a, _b, _owner, _manager, _lead, _staff;

    private async Task SetupAsync()
    {
        _db = new ShiftDbContext(
            new DbContextOptionsBuilder<ShiftDbContext>().UseInMemoryDatabase(Guid.NewGuid().ToString()).Options,
            new FakeTenantProvider { CurrentTenantId = _t });
        var (a, b) = (new Branch { TenantId = _t, Name = "Kadıköy" }, new Branch { TenantId = _t, Name = "Moda" });
        _db.AddRange(a, b);
        Guid P(string n, RoleType r, bool inA = true)
        {
            var (u, role) = (new User { TenantId = _t, FullName = n, Email = n + "@x.com", PasswordHash = "x", IsActive = true }, new Role { Type = r, Name = r.ToString() });
            _db.AddRange(u, role, new UserRole { TenantId = _t, UserId = u.Id, RoleId = role.Id });
            if (inA) _db.Add(new UserBranch { TenantId = _t, UserId = u.Id, BranchId = a.Id });
            return u.Id;
        }
        (_a, _b) = (a.Id, b.Id);
        (_owner, _manager, _lead, _staff) = (P("sahip", RoleType.Owner, false), P("mudur", RoleType.Manager), P("kidemli", RoleType.AssistantManager), P("personel", RoleType.Staff));
        await _db.SaveChangesAsync();
    }

    private FakeCurrentUserProvider As(Guid u) => new() { CurrentUserId = u };
    private StockItemHandlers Items(Guid? by = null) => new(_db, As(by ?? _manager));
    private StockOrderHandlers Orders(Guid? by = null) => new(_db, As(by ?? _manager));
    private SupplierHandlers Firms => new(_db);
    private async Task<StockBoardDto> Board(Guid? branch = null, Guid? by = null) => await new StockBoardHandlers(_db, As(by ?? _manager)).Handle(new StockBoardQuery(branch ?? _a), default);
    private async Task<StockItemDto> Item(string name) => (await Board()).Items.Single(i => i.Name == name);

    private Task<Guid> Firm(string name = "Süt Ana", Guid? branch = null)
        => Firms.Handle(new SaveSupplierCommand(null, branch ?? _a, name, "0532 123 45 67", null, 0b10010, null), default);
    private Task<Guid> Add(string name, decimal min = 0, decimal par = 0, decimal? have = null, Guid? firm = null, decimal? pack = null)
        => Items().Handle(new SaveStockItemCommand(null, _a, name, "Soğuk dolap", "lt", pack is null ? null : "koli", pack, firm, min, par, have), default);
    private Task<Guid> Order(Guid firm, params (Guid Id, decimal Q)[] lines)
        => Orders().Handle(new SaveStockOrderCommand(null, _a, firm, lines.Select(l => new StockOrderInput(l.Id, l.Q)).ToList(), null, null), default);
    private async Task<StockOrderDto> Get(Guid id) => await new StockBoardHandlers(_db, As(_manager)).Handle(new StockOrderQuery(id), default);

    [Theory]
    [InlineData(null, 5, StockState.Unknown)]
    [InlineData(0, 0, StockState.Out)]
    [InlineData(5, 5, StockState.Low)]
    [InlineData(6, 5, StockState.Ok)]
    [InlineData(1, 0, StockState.Ok)]   // sınır yoksa uyarı yok
    public void Durum(int? have, int min, StockState expected) => Assert.Equal(expected, StockRules.State(have, min));

    [Theory]
    [InlineData(4, 0, 20, null, 16)]
    [InlineData(4, 10, 20, null, 6)]     // yoldaki düşülür
    [InlineData(4, 0, 20, 12, 24)]       // tam koliye yuvarlanır
    [InlineData(20, 0, 20, 12, 0)]
    [InlineData(4, 0, 0, null, 0)]       // hedef yok
    [InlineData(null, 0, 20, null, 0)]   // sayılmamış
    public void Oneri(int? have, int coming, int par, int? pack, int expected) => Assert.Equal(expected, StockRules.Suggest(have, coming, par, pack));

    [Fact]
    public async Task Ayni_Adli_Urun_Ve_Firma_Ikinci_Kez_Eklenmez()
    {
        await SetupAsync();
        await Add("Yulaf sütü");
        await Assert.ThrowsAsync<InvalidOperationException>(() => Add("yulaf  SUTU"));
        await Firm();
        await Assert.ThrowsAsync<InvalidOperationException>(() => Firm("SÜT ANA"));
        Assert.Equal(1, await Items().Handle(new AddStockItemsCommand(_a, ["Yulaf Sütü", "Şeker", "şeker"], null, "kg", null), default));
        Assert.Equal(2, (await Board()).Items.Count);
    }

    [Fact]
    public async Task Sayim_Yalniz_Yazilani_Degistirir_Ve_Yeni_Azalani_Bir_Kez_Haber_Verir()
    {
        await SetupAsync();
        var (milk, sugar) = (await Add("Süt", 5, 20, 12), await Add("Şeker", 2, 10, 8));
        var result = await Items(_lead).Handle(new CountStockCommand(_a, [new(milk, 3)]), default);
        Assert.Equal(new StockCountResult(1, 1, 1), result);
        Assert.Equal(8, (await Item("Şeker")).OnHand);
        var m = await Item("Süt");
        Assert.Equal((3m, StockState.Low, 17m, "kidemli"), (m.OnHand, m.State, m.Suggested, m.CountedBy));
        var told = await _db.Notifications.Where(n => n.Type == NotificationType.StockLow).ToListAsync();
        Assert.Equal((_manager, _a), (told.Single().UserId, told.Single().BranchId));
        Assert.Contains("Süt", told[0].Message);

        await Items(_lead).Handle(new CountStockCommand(_a, [new(milk, 2)]), default);   // zaten azalmıştı
        Assert.Equal(1, await _db.Notifications.CountAsync(n => n.Type == NotificationType.StockLow));
        Assert.Equal([-1m, -9m, 12m], (await new StockBoardHandlers(_db, As(_manager)).Handle(new StockHistoryQuery(milk), default)).Select(h => h.Delta));
    }

    [Fact]
    public async Task Fire_Stoktan_Duser_Eldekinden_Cok_Olamaz()
    {
        await SetupAsync();
        var id = await Add("Süt", have: 4);
        await Items().Handle(new WasteStockCommand(id, 1.5m, "Tarihi geçti"), default);
        Assert.Equal(2.5m, (await Item("Süt")).OnHand);
        var e = await Assert.ThrowsAsync<InvalidOperationException>(() => Items().Handle(new WasteStockCommand(id, 3, null), default));
        Assert.Contains("2,5 lt", e.Message);
        var none = await Add("Krema");
        await Assert.ThrowsAsync<InvalidOperationException>(() => Items().Handle(new WasteStockCommand(none, 1, null), default));
    }

    [Fact]
    public async Task Siparis_Taslak_Gonder_Parca_Parca_Gel()
    {
        await SetupAsync();
        var firm = await Firm();
        var (milk, cream) = (await Add("Süt", 5, 20, 4, firm), await Add("Krema", 1, 6, 1, firm));
        var id = await Order(firm, (milk, 16), (cream, 5));
        Assert.Equal(0, (await Item("Süt")).OnOrder);              // taslak yolda sayılmaz
        await Orders().Handle(new SendStockOrderCommand(id), default);
        Assert.Equal((16m, 0m), ((await Item("Süt")).OnOrder, (await Item("Süt")).Suggested));
        await Assert.ThrowsAsync<InvalidOperationException>(() => Orders().Handle(new SaveStockOrderCommand(id, _a, firm, [new(milk, 1)], null, null), default));
        await Assert.ThrowsAsync<InvalidOperationException>(() => Items().Handle(new DeleteStockItemCommand(milk), default));
        await Assert.ThrowsAsync<InvalidOperationException>(() => Firms.Handle(new DeleteSupplierCommand(firm), default));

        var line = (await Get(id)).Lines;
        var first = new ReceiveStockOrderCommand(id, 0, [new(line[0].Id, 10)], false);
        Assert.Equal(StockOrderStatus.Partial, (await Orders().Handle(first, default)).Status);
        await Assert.ThrowsAsync<InvalidOperationException>(() => Orders().Handle(first, default));   // aynı teslimat iki kez yazılmaz
        Assert.Equal((14m, 6m), ((await Item("Süt")).OnHand, (await Item("Süt")).OnOrder));
        await Assert.ThrowsAsync<InvalidOperationException>(() => Orders().Handle(new CancelStockOrderCommand(id), default));

        Assert.Equal(StockOrderStatus.Received, (await Orders().Handle(new ReceiveStockOrderCommand(id, 1, [new(line[1].Id, 7)], true), default)).Status);
        Assert.Equal((8m, 0m), ((await Item("Krema")).OnHand, (await Item("Süt")).OnOrder));   // fazla gelen de girer
        Assert.NotNull((await Get(id)).ClosedAt);
    }

    [Fact]
    public async Task Hic_Gelmeyen_Siparis_Kapaninca_Iptal_Taslak_Silinir()
    {
        await SetupAsync();
        var firm = await Firm();
        var milk = await Add("Süt", firm: firm, have: 1);
        var sent = await Order(firm, (milk, 5));
        await Orders().Handle(new SendStockOrderCommand(sent), default);
        Assert.Equal(StockOrderStatus.Cancelled, (await Orders().Handle(new ReceiveStockOrderCommand(sent, 0, [], true), default)).Status);
        var draft = await Order(firm, (milk, 5));
        Assert.Equal(2, (await Get(draft)).Number);
        await Orders().Handle(new SaveStockOrderCommand(draft, _a, firm, [new(milk, 9)], null, "Sabah gelsin"), default);
        Assert.Equal(9, (await Get(draft)).Lines.Single().Quantity);
        await Orders().Handle(new CancelStockOrderCommand(draft), default);
        Assert.False(await _db.StockOrders.AnyAsync(o => o.Id == draft));
        Assert.Equal(1, (await Item("Süt")).OnHand);
    }

    [Fact]
    public async Task Defterdeki_Biten_Urun_Gorunur_Mal_Gelince_Kapanir()
    {
        await SetupAsync();
        var firm = await Firm();
        var milk = await Add("Yulaf sütü", have: 3, firm: firm);
        ShiftNote N(string subject, bool secret = false) => new() { TenantId = _t, BranchId = _a, NoteDate = new(2027, 1, 2), Content = "", Category = NoteCategory.Supply, Subject = subject, ManagersOnly = secret };
        var (mine, other, hidden) = (N("yulaf sütü"), N("Peçete"), N("Yulaf Sütü", true));
        _db.AddRange(mine, other, hidden);
        await _db.SaveChangesAsync();
        Assert.True((await Item("Yulaf sütü")).ReportedOut);

        var id = await Order(firm, (milk, 5));
        await Orders().Handle(new SendStockOrderCommand(id), default);
        var line = (await Get(id)).Lines.Single().Id;
        // Kıdemli yöneticilere özel notu göremez, kapatamaz da.
        Assert.Equal(1, (await Orders(_lead).Handle(new ReceiveStockOrderCommand(id, 0, [new(line, 5)], false), default)).ResolvedNotes);
        Assert.NotNull(mine.ResolvedAt);
        Assert.Null(other.ResolvedAt);
        Assert.Null(hidden.ResolvedAt);
    }

    [Fact]
    public async Task Ana_Sayfa_Ozeti_Siparisi_Yolda_Olani_Saymaz_Gunu_Geleni_Soyler()
    {
        await SetupAsync();
        var firm = await Firm();
        var (milk, _) = (await Add("Süt", 5, 20, 2, firm), await Add("Şeker", 5, 20, 0, firm));
        async Task<StockAttentionDto> Attention() => await new StockBoardHandlers(_db, As(_manager)).Handle(new StockAttentionQuery(_a), default);
        Assert.Equal(["Şeker", "Süt"], (await Attention()).Low);   // biten başta
        var today = DateOnly.FromDateTime(BusinessTime.Now());
        var id = await Orders().Handle(new SaveStockOrderCommand(null, _a, firm, [new(milk, 18)], today, null), default);
        await Orders().Handle(new SendStockOrderCommand(id), default);
        var after = await Attention();
        Assert.Equal(["Şeker"], after.Low);
        Assert.Equal((id, "Süt Ana"), (after.Due.Single().Id, after.Due.Single().SupplierName));
    }

    [Fact]
    public async Task Baska_Subeye_Kopyalanir_Miktar_Gitmez()
    {
        await SetupAsync();
        await Add("Süt", 5, 20, 12, await Firm());
        Assert.Equal(1, await Items(_owner).Handle(new CopyStockCommand(_a, _b), default));
        Assert.Equal(0, await Items(_owner).Handle(new CopyStockCommand(_a, _b), default));
        var board = await Board(_b, _owner);
        Assert.Null(board.Items.Single().OnHand);
        Assert.Equal(board.Suppliers.Single().Id, board.Items.Single().SupplierId);
        Assert.NotEqual((await Board()).Suppliers.Single().Id, board.Suppliers.Single().Id);
    }

    [Fact]
    public async Task Baska_Subenin_Urunu_Ve_Firmasi_Kullanilamaz()
    {
        await SetupAsync();
        var (here, there) = (await Firm(), await Firm("Kahveci", _b));
        var milk = await Add("Süt", firm: here);
        await Assert.ThrowsAsync<InvalidOperationException>(() => Add("Çekirdek", firm: there));
        await Assert.ThrowsAsync<InvalidOperationException>(() => Orders().Handle(new SaveStockOrderCommand(null, _b, there, [new(milk, 1)], null, null), default));
        await Assert.ThrowsAsync<InvalidOperationException>(() => Firm("X firma", Guid.NewGuid()));   // başka işletmenin şubesi
    }

    [Fact]
    public async Task Silinen_Firmanin_Iletisimi_Urunun_Fire_Nedeni_Kalmaz()
    {
        await SetupAsync();
        var (used, unused) = (await Firm("Ali Yılmaz"), await Firm("Hiç Sipariş Yok"));
        var milk = await Add("Süt", firm: used, have: 5);
        var order = await Order(used, (milk, 5));
        await Orders().Handle(new SendStockOrderCommand(order), default);
        await Orders().Handle(new CancelStockOrderCommand(order), default);
        await Items().Handle(new WasteStockCommand(milk, 1, "Ayşe döktü"), default);

        await Firms.Handle(new DeleteSupplierCommand(unused), default);
        Assert.False(await _db.Suppliers.AnyAsync(s => s.Id == unused));
        await Firms.Handle(new DeleteSupplierCommand(used), default);
        var left = await _db.Suppliers.SingleAsync(s => s.Id == used);
        Assert.Equal(("Ali Yılmaz", null, null, null, false), (left.Name, left.Phone, left.Email, left.Note, left.IsActive));
        Assert.Null((await _db.StockItems.SingleAsync()).SupplierId);

        await Items().Handle(new DeleteStockItemCommand(milk), default);
        Assert.All(await _db.StockMovements.ToListAsync(), m => Assert.Null(m.Note));
    }

    [Fact]
    public async Task Yetki_Kendi_Subesiyle_Sinirli()
    {
        await SetupAsync();
        Task Check(Guid who, object request) => new AccessPolicy(_db, As(who)).CheckAsync(request, default);
        var firmB = await Firm("Kahveci", _b);
        var itemB = new StockItem { TenantId = _t, BranchId = _b, Name = "Çekirdek", Unit = "kg" };
        var orderB = new StockOrder { TenantId = _t, BranchId = _b, SupplierId = firmB, Number = 1 };
        _db.AddRange(itemB, orderB);
        await _db.SaveChangesAsync();
        foreach (var who in new[] { _owner, _manager, _lead }) await Check(who, new StockBoardQuery(_a));
        await Assert.ThrowsAsync<ForbiddenAccessException>(() => Check(_staff, new StockBoardQuery(_a)));
        foreach (var request in new object[] { new StockBoardQuery(_b), new DeleteStockItemCommand(itemB.Id), new WasteStockCommand(itemB.Id, 1, null),
            new StockHistoryQuery(itemB.Id), new DeleteSupplierCommand(firmB), new StockOrderQuery(orderB.Id), new SendStockOrderCommand(orderB.Id),
            new ReceiveStockOrderCommand(orderB.Id, 0, [], true), new CancelStockOrderCommand(orderB.Id), new CopyStockCommand(_b, _a), new CopyStockCommand(_a, _b) })
        {
            await Assert.ThrowsAsync<ForbiddenAccessException>(() => Check(_manager, request));
            await Check(_owner, request);
        }
    }

    [Fact]
    public void Gecersiz_Girdi_Reddedilir()
    {
        var item = new SaveStockItemCommand(null, _a, "Süt", null, "lt", null, null, null, 5, 20, null);
        bool Ok(SaveStockItemCommand c) => new SaveStockItemValidator().Validate(c).IsValid;
        Assert.True(Ok(item));
        Assert.False(Ok(item with { ParLevel = 5 }));          // hedef sınırdan büyük olmalı
        Assert.True(Ok(item with { ParLevel = 0 }));
        Assert.False(Ok(item with { PackName = "koli" }));     // içi yazılmamış
        Assert.False(Ok(item with { MinLevel = 0.005m }));
        Assert.False(new CountStockValidator().Validate(new CountStockCommand(_a, [new(_b, 1), new(_b, 2)])).IsValid);
        Assert.False(new ReceiveStockOrderValidator().Validate(new ReceiveStockOrderCommand(_a, 0, [], false)).IsValid);
        Assert.False(new SaveSupplierValidator().Validate(new SaveSupplierCommand(null, _a, "Firma", "abc", null, 0, null)).IsValid);
    }
}
