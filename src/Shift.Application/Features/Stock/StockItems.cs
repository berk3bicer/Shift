using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;
using Shift.Domain.Entities;

namespace Shift.Application.Features.Stock;

// Id null = yeni ürün. OnHand yalnız yeni üründe okunur; sonrası sayımla değişir.
public record SaveStockItemCommand(Guid? Id, Guid BranchId, string Name, string? Group, string Unit, string? PackName, decimal? PackSize,
    Guid? SupplierId, decimal MinLevel, decimal ParLevel, decimal? OnHand) : IRequest<Guid>;

// Listeden ekle: her ad bir ürün, geri kalanı ortak. Aynı adlı ürün atlanır; eklenen sayısı döner.
public record AddStockItemsCommand(Guid BranchId, IReadOnlyList<string> Names, string? Group, string Unit, Guid? SupplierId) : IRequest<int>;
public record DeleteStockItemCommand(Guid Id) : IRequest;
public record WasteStockCommand(Guid ItemId, decimal Quantity, string? Note) : IRequest;

// Yalnız yazılan ürünler gelir; boş bırakılan sayılmamıştır ve değişmez.
public record CountStockCommand(Guid BranchId, IReadOnlyList<StockCountLine> Lines) : IRequest<StockCountResult>;
public record StockCountLine(Guid ItemId, decimal Quantity);
public record StockCountResult(int Counted, int Changed, int Low);

// Ürünleri ve tedarikçileri başka şubeden alır; miktar alınmaz. Burada aynı adla olan atlanır.
public record CopyStockCommand(Guid FromBranchId, Guid ToBranchId) : IRequest<int>;

public class SaveStockItemValidator : AbstractValidator<SaveStockItemCommand>
{
    public SaveStockItemValidator()
    {
        RuleFor(x => x.Name).Must(n => StockRules.Clean(n)?.Length is >= 2 and <= 80).WithMessage("Ürün adı 2 ile 80 karakter arasında olmalı.");
        RuleFor(x => x.Group).Must(g => (StockRules.Clean(g)?.Length ?? 0) <= 40).WithMessage("Depo yeri en çok 40 karakter olabilir.");
        RuleFor(x => x.Unit).Must(u => StockRules.Clean(u)?.Length is >= 1 and <= 15).WithMessage("Birim yaz. Örnek: kg, lt, adet.");
        RuleFor(x => x).Must(x => StockRules.Clean(x.PackName) is null == x.PackSize is null).WithMessage("Koliyle alıyorsan adını ve içindeki miktarı birlikte yaz.");
        RuleFor(x => x.PackName).Must(p => (StockRules.Clean(p)?.Length ?? 0) <= 15).WithMessage("Paket adı en çok 15 karakter olabilir.");
        RuleFor(x => x.PackSize).Must(p => p is null || StockRules.ValidQuantity(p.Value)).WithMessage("Paketin içindeki miktar sıfırdan büyük olmalı.");
        RuleFor(x => x).Must(x => StockRules.ValidLevel(x.MinLevel) && StockRules.ValidLevel(x.ParLevel) && (x.OnHand is null || StockRules.ValidLevel(x.OnHand.Value)))
            .WithMessage("Miktar 0 ile 100.000 arasında, en çok iki ondalıklı olmalı.");
        RuleFor(x => x).Must(x => x.ParLevel == 0 || x.ParLevel > x.MinLevel).WithMessage("Hedef miktar, uyarı sınırından büyük olmalı.");
    }
}

public class AddStockItemsValidator : AbstractValidator<AddStockItemsCommand>
{
    public AddStockItemsValidator()
    {
        RuleFor(x => x.Names).Must(n => n is { Count: >= 1 and <= 200 }).WithMessage("En az 1, en çok 200 ürün yaz.");
        RuleForEach(x => x.Names).Must(n => StockRules.Clean(n)?.Length is >= 2 and <= 80).WithMessage("Ürün adı 2 ile 80 karakter arasında olmalı.");
        RuleFor(x => x.Group).Must(g => (StockRules.Clean(g)?.Length ?? 0) <= 40).WithMessage("Depo yeri en çok 40 karakter olabilir.");
        RuleFor(x => x.Unit).Must(u => StockRules.Clean(u)?.Length is >= 1 and <= 15).WithMessage("Birim yaz. Örnek: kg, lt, adet.");
    }
}

public class WasteStockValidator : AbstractValidator<WasteStockCommand>
{
    public WasteStockValidator()
    {
        RuleFor(x => x.Quantity).Must(StockRules.ValidQuantity).WithMessage("Fire miktarı sıfırdan büyük, en çok iki ondalıklı olmalı.");
        RuleFor(x => x.Note).MaximumLength(200).WithMessage("Açıklama en çok 200 karakter olabilir.");
    }
}

public class CountStockValidator : AbstractValidator<CountStockCommand>
{
    public CountStockValidator()
    {
        RuleFor(x => x.Lines).Must(l => l is { Count: >= 1 and <= 1000 }).WithMessage("En az bir ürünü say.");
        RuleFor(x => x.Lines).Must(l => l is null || l.Select(x => x.ItemId).Distinct().Count() == l.Count).WithMessage("Aynı ürün iki kez yazılmış.");
        RuleForEach(x => x.Lines).Must(l => StockRules.ValidLevel(l.Quantity)).WithMessage("Miktar 0 ile 100.000 arasında, en çok iki ondalıklı olmalı.");
    }
}

public class StockItemHandlers : IRequestHandler<SaveStockItemCommand, Guid>, IRequestHandler<AddStockItemsCommand, int>,
    IRequestHandler<DeleteStockItemCommand>, IRequestHandler<WasteStockCommand>, IRequestHandler<CountStockCommand, StockCountResult>,
    IRequestHandler<CopyStockCommand, int>
{
    private readonly IShiftDbContext _db;
    private readonly ICurrentUserProvider _currentUser;

    public StockItemHandlers(IShiftDbContext db, ICurrentUserProvider currentUser)
    {
        _db = db;
        _currentUser = currentUser;
    }

    private Guid Me => _currentUser.GetUserId() ?? throw new UnauthorizedAccessException("Oturum bulunamadı.");

    public async Task<Guid> Handle(SaveStockItemCommand r, CancellationToken ct)
    {
        await StockRules.BranchExistsAsync(_db, r.BranchId, ct);
        await SupplierInBranchAsync(r.SupplierId, r.BranchId, ct);
        var name = StockRules.Clean(r.Name)!;
        var key = SearchText.Fold(name);
        var others = await _db.StockItems.Where(i => i.BranchId == r.BranchId && i.IsActive && i.Id != r.Id).Select(i => i.Name).ToListAsync(ct);
        if (others.Any(o => SearchText.Fold(o) == key)) throw new InvalidOperationException($"\"{name}\" zaten listede.");

        StockItem item;
        if (r.Id is { } id)
        {
            item = await _db.StockItems.FirstOrDefaultAsync(i => i.Id == id && i.BranchId == r.BranchId && i.IsActive, ct)
                ?? throw new KeyNotFoundException("Ürün bulunamadı.");
            item.UpdatedAt = DateTime.UtcNow;
        }
        else _db.StockItems.Add(item = new StockItem { BranchId = r.BranchId });

        (item.Name, item.Group, item.Unit, item.SupplierId) = (name, StockRules.Clean(r.Group), StockRules.Clean(r.Unit)!, r.SupplierId);
        (item.PackName, item.PackSize, item.MinLevel, item.ParLevel) = (StockRules.Clean(r.PackName), r.PackSize, r.MinLevel, r.ParLevel);
        if (r.Id is null && r.OnHand is { } first) StockRules.Apply(_db, item, StockMovementKind.Count, first, Me);
        await _db.SaveChangesAsync(ct);
        return item.Id;
    }

    public async Task<int> Handle(AddStockItemsCommand r, CancellationToken ct)
    {
        await StockRules.BranchExistsAsync(_db, r.BranchId, ct);
        await SupplierInBranchAsync(r.SupplierId, r.BranchId, ct);
        var known = await KnownItemsAsync(r.BranchId, ct);
        var added = 0;
        foreach (var raw in r.Names)
        {
            var name = StockRules.Clean(raw)!;
            if (!known.Add(SearchText.Fold(name))) continue;
            _db.StockItems.Add(new StockItem
            {
                BranchId = r.BranchId, Name = name, Group = StockRules.Clean(r.Group), Unit = StockRules.Clean(r.Unit)!, SupplierId = r.SupplierId
            });
            added++;
        }
        await _db.SaveChangesAsync(ct);
        return added;
    }

    public async Task Handle(DeleteStockItemCommand r, CancellationToken ct)
    {
        if (await _db.StockItems.FirstOrDefaultAsync(i => i.Id == r.Id && i.IsActive, ct) is not { } item) return;
        if (await _db.StockOrderLines.AnyAsync(l => l.ItemId == r.Id && l.Order.ClosedAt == null, ct))
            throw new InvalidOperationException("Bu ürün açık bir siparişte. Önce o siparişi kapat.");
        // Eski siparişler için satır durur; elle yazılan fire nedenleri artık gerekmez.
        foreach (var m in await _db.StockMovements.Where(m => m.ItemId == r.Id && m.Note != null).ToListAsync(ct)) m.Note = null;
        item.IsActive = false;
        item.UpdatedAt = DateTime.UtcNow;
        await _db.SaveChangesAsync(ct);
    }

    public async Task Handle(WasteStockCommand r, CancellationToken ct)
    {
        var item = await _db.StockItems.FirstOrDefaultAsync(i => i.Id == r.ItemId && i.IsActive, ct)
            ?? throw new KeyNotFoundException("Ürün bulunamadı.");
        if (item.OnHand is not > 0) throw new InvalidOperationException("Stokta görünmeyen üründen fire yazılamaz. Önce ürünü say.");
        if (r.Quantity > item.OnHand) throw new InvalidOperationException($"Stokta {Amount(item.OnHand.Value)} {item.Unit} var. Fire bundan çok olamaz.");
        var before = StockRules.State(item.OnHand, item.MinLevel);
        StockRules.Apply(_db, item, StockMovementKind.Waste, r.Quantity, Me, StockRules.Clean(r.Note));
        if (!StockRules.NeedsOrder(before) && StockRules.NeedsOrder(StockRules.State(item.OnHand, item.MinLevel)))
            await StockRules.TellLowAsync(_db, item.BranchId, Me, [item.Name], ct);
        await _db.SaveChangesAsync(ct);
    }

    public async Task<StockCountResult> Handle(CountStockCommand r, CancellationToken ct)
    {
        var ids = r.Lines.Select(l => l.ItemId).ToList();
        var items = await _db.StockItems.Where(i => i.BranchId == r.BranchId && i.IsActive && ids.Contains(i.Id)).ToDictionaryAsync(i => i.Id, ct);
        var (counted, changed, low) = (0, 0, 0);
        var fell = new List<string>();
        foreach (var line in r.Lines)
        {
            if (!items.TryGetValue(line.ItemId, out var item)) continue;   // sayım sürerken silinen ürün
            var (had, before) = (item.OnHand, StockRules.State(item.OnHand, item.MinLevel));
            StockRules.Apply(_db, item, StockMovementKind.Count, line.Quantity, Me);
            counted++;
            if (had != line.Quantity) changed++;
            if (!StockRules.NeedsOrder(StockRules.State(item.OnHand, item.MinLevel))) continue;
            low++;
            if (!StockRules.NeedsOrder(before)) fell.Add(item.Name);
        }
        if (counted == 0) throw new InvalidOperationException("Sayılan ürünler artık listede yok. Sayfayı yenile.");
        await StockRules.TellLowAsync(_db, r.BranchId, Me, fell, ct);
        await _db.SaveChangesAsync(ct);
        return new StockCountResult(counted, changed, low);
    }

    public async Task<int> Handle(CopyStockCommand r, CancellationToken ct)
    {
        if (r.FromBranchId == r.ToBranchId) throw new InvalidOperationException("Başka bir şube seç.");
        await StockRules.BranchExistsAsync(_db, r.ToBranchId, ct);
        var mine = (await _db.Suppliers.Where(s => s.BranchId == r.ToBranchId && s.IsActive).ToListAsync(ct))
            .GroupBy(s => SearchText.Fold(s.Name)).ToDictionary(g => g.Key, g => g.First().Id);
        var map = new Dictionary<Guid, Guid>();
        foreach (var s in await _db.Suppliers.AsNoTracking().Where(s => s.BranchId == r.FromBranchId && s.IsActive).ToListAsync(ct))
        {
            var key = SearchText.Fold(s.Name);
            if (!mine.TryGetValue(key, out var id))
            {
                var copy = new Supplier { BranchId = r.ToBranchId, Name = s.Name, Phone = s.Phone, Email = s.Email, DeliveryDays = s.DeliveryDays, Note = s.Note };
                _db.Suppliers.Add(copy);
                mine[key] = id = copy.Id;
            }
            map[s.Id] = id;
        }

        var known = await KnownItemsAsync(r.ToBranchId, ct);
        var added = 0;
        foreach (var i in await _db.StockItems.AsNoTracking().Where(i => i.BranchId == r.FromBranchId && i.IsActive).ToListAsync(ct))
        {
            if (!known.Add(SearchText.Fold(i.Name))) continue;
            _db.StockItems.Add(new StockItem
            {
                BranchId = r.ToBranchId, Name = i.Name, Group = i.Group, Unit = i.Unit, PackName = i.PackName, PackSize = i.PackSize,
                MinLevel = i.MinLevel, ParLevel = i.ParLevel,
                SupplierId = i.SupplierId is { } s && map.TryGetValue(s, out var to) ? to : null
            });
            added++;
        }
        await _db.SaveChangesAsync(ct);
        return added;
    }

    private async Task<HashSet<string>> KnownItemsAsync(Guid branchId, CancellationToken ct)
        => (await _db.StockItems.Where(i => i.BranchId == branchId && i.IsActive).Select(i => i.Name).ToListAsync(ct)).Select(SearchText.Fold).ToHashSet();

    private async Task SupplierInBranchAsync(Guid? supplierId, Guid branchId, CancellationToken ct)
    {
        if (supplierId is { } s && !await _db.Suppliers.AnyAsync(x => x.Id == s && x.BranchId == branchId && x.IsActive, ct))
            throw new InvalidOperationException("Tedarikçi bulunamadı.");
    }

    private static string Amount(decimal n) => n.ToString("0.##", System.Globalization.CultureInfo.GetCultureInfo("tr-TR"));
}
