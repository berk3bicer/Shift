using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Authorization;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;
using Shift.Domain.Entities;

namespace Shift.Application.Features.Stock;

// Stok sayfasının tamamı: ürünler, tedarikçiler, açık ve son kapanan siparişler.
public record StockBoardQuery(Guid BranchId) : IRequest<StockBoardDto>;
public record StockOrderQuery(Guid Id) : IRequest<StockOrderDto>;
// Ana sayfadaki satırlar için kısa özet.
public record StockAttentionQuery(Guid BranchId) : IRequest<StockAttentionDto>;
// Ürünün son hareketleri, yeniden eskiye.
public record StockHistoryQuery(Guid ItemId) : IRequest<IReadOnlyList<StockMovementDto>>;

public record StockBoardDto(IReadOnlyList<StockItemDto> Items, IReadOnlyList<SupplierDto> Suppliers, IReadOnlyList<StockOrderDto> Orders);

// ReportedOut: ekip vardiya defterine "bitti" yazmış.
public record StockItemDto(Guid Id, string Name, string? Group, string Unit, string? PackName, decimal? PackSize, Guid? SupplierId,
    decimal MinLevel, decimal ParLevel, decimal? OnHand, DateTime? CountedAt, string? CountedBy,
    decimal OnOrder, decimal Suggested, StockState State, bool ReportedOut);

public record SupplierDto(Guid Id, string Name, string? Phone, string? Email, int DeliveryDays, string? Note);

public record StockOrderDto(Guid Id, int Number, Guid SupplierId, string SupplierName, StockOrderStatus Status, DateOnly? ExpectedOn,
    string? Note, string? CreatedBy, DateTime CreatedAt, DateTime? SentAt, DateTime? ClosedAt, int Receipts, IReadOnlyList<StockOrderLineDto> Lines);

public record StockOrderLineDto(Guid Id, Guid ItemId, string Name, string Unit, string? PackName, decimal? PackSize, decimal Quantity, decimal Received);

public record StockMovementDto(Guid Id, StockMovementKind Kind, decimal Delta, decimal After, DateTime At, string? By, string? Note, int? OrderNumber);

public record StockAttentionDto(IReadOnlyList<string> Low, IReadOnlyList<StockDeliveryDto> Due);
public record StockDeliveryDto(Guid Id, string SupplierName, DateOnly ExpectedOn);

public class StockBoardHandlers : IRequestHandler<StockBoardQuery, StockBoardDto>, IRequestHandler<StockOrderQuery, StockOrderDto>,
    IRequestHandler<StockAttentionQuery, StockAttentionDto>, IRequestHandler<StockHistoryQuery, IReadOnlyList<StockMovementDto>>
{
    public const int ClosedOrders = 30;
    public const int HistoryRows = 50;
    private static readonly StringComparer Tr = StringComparer.Create(new("tr-TR"), true);

    private readonly IShiftDbContext _db;
    private readonly ICurrentUserProvider _currentUser;

    public StockBoardHandlers(IShiftDbContext db, ICurrentUserProvider currentUser)
    {
        _db = db;
        _currentUser = currentUser;
    }

    public async Task<StockBoardDto> Handle(StockBoardQuery q, CancellationToken ct)
    {
        var me = await AccessScope.LoadAsync(_db, _currentUser, ct);
        var onOrder = await StockRules.OnOrderAsync(_db, q.BranchId, ct);
        var reported = (await StockRules.OpenSupplyNotes(_db, q.BranchId, me).Select(n => n.Subject!).ToListAsync(ct))
            .Select(SearchText.Fold).ToHashSet();

        var rows = await _db.StockItems.AsNoTracking().Where(i => i.BranchId == q.BranchId && i.IsActive)
            .Select(i => new { Item = i, CountedBy = i.CountedByUser != null ? i.CountedByUser.FullName : null }).ToListAsync(ct);
        var items = rows.OrderBy(r => r.Item.Name, Tr).Select(r =>
        {
            var i = r.Item;
            var coming = onOrder.GetValueOrDefault(i.Id);
            return new StockItemDto(i.Id, i.Name, i.Group, i.Unit, i.PackName, i.PackSize, i.SupplierId, i.MinLevel, i.ParLevel,
                i.OnHand, i.CountedAt, r.CountedBy, coming, StockRules.Suggest(i.OnHand, coming, i.ParLevel, i.PackSize),
                StockRules.State(i.OnHand, i.MinLevel), reported.Contains(SearchText.Fold(i.Name)));
        }).ToList();

        var suppliers = (await _db.Suppliers.AsNoTracking().Where(s => s.BranchId == q.BranchId && s.IsActive).ToListAsync(ct))
            .OrderBy(s => s.Name, Tr).Select(s => new SupplierDto(s.Id, s.Name, s.Phone, s.Email, s.DeliveryDays, s.Note)).ToList();

        var orders = _db.StockOrders.AsNoTracking().Where(o => o.BranchId == q.BranchId);
        var open = await ToDtosAsync(orders.Where(o => o.ClosedAt == null).OrderByDescending(o => o.Number), ct);
        var closed = await ToDtosAsync(orders.Where(o => o.ClosedAt != null).OrderByDescending(o => o.ClosedAt).Take(ClosedOrders), ct);
        return new StockBoardDto(items, suppliers, [.. open, .. closed]);
    }

    public async Task<StockOrderDto> Handle(StockOrderQuery q, CancellationToken ct)
        => (await ToDtosAsync(_db.StockOrders.AsNoTracking().Where(o => o.Id == q.Id), ct)).FirstOrDefault()
            ?? throw new KeyNotFoundException("Sipariş bulunamadı.");

    public async Task<StockAttentionDto> Handle(StockAttentionQuery q, CancellationToken ct)
    {
        var today = DateOnly.FromDateTime(BusinessTime.Now());
        var onOrder = await StockRules.OnOrderAsync(_db, q.BranchId, ct);
        // Siparişi yolda olan ürün için yapılacak bir iş kalmamıştır.
        var low = (await _db.StockItems.AsNoTracking().Where(i => i.BranchId == q.BranchId && i.IsActive && i.OnHand != null).ToListAsync(ct))
            .Where(i => StockRules.NeedsOrder(StockRules.State(i.OnHand, i.MinLevel)) && !onOrder.ContainsKey(i.Id))
            .OrderBy(i => i.OnHand > 0).ThenBy(i => i.Name, Tr).Select(i => i.Name).ToList();
        var due = await _db.StockOrders
            .Where(o => o.BranchId == q.BranchId && StockRules.Waiting.Contains(o.Status) && o.ExpectedOn != null && o.ExpectedOn <= today)
            .OrderBy(o => o.ExpectedOn).Select(o => new StockDeliveryDto(o.Id, o.Supplier.Name, o.ExpectedOn!.Value)).ToListAsync(ct);
        return new StockAttentionDto(low, due);
    }

    public async Task<IReadOnlyList<StockMovementDto>> Handle(StockHistoryQuery q, CancellationToken ct)
        => await _db.StockMovements.Where(m => m.ItemId == q.ItemId).OrderByDescending(m => m.CreatedAt).Take(HistoryRows)
            .Select(m => new StockMovementDto(m.Id, m.Kind, m.Delta, m.After, m.CreatedAt,
                m.CreatedByUser != null ? m.CreatedByUser.FullName : null, m.Note, m.Order != null ? m.Order.Number : null))
            .ToListAsync(ct);

    private static async Task<List<StockOrderDto>> ToDtosAsync(IQueryable<StockOrder> query, CancellationToken ct)
        => (await query.Include(o => o.Lines).Include(o => o.Supplier).Include(o => o.CreatedByUser).ToListAsync(ct))
            .Select(o => new StockOrderDto(o.Id, o.Number, o.SupplierId, o.Supplier.Name, o.Status, o.ExpectedOn, o.Note,
                o.CreatedByUser?.FullName, o.CreatedAt, o.SentAt, o.ClosedAt, o.Receipts,
                o.Lines.OrderBy(l => l.Position).Select(l => new StockOrderLineDto(l.Id, l.ItemId, l.Name, l.Unit, l.PackName, l.PackSize,
                    l.Quantity, l.Received)).ToList())).ToList();
}
