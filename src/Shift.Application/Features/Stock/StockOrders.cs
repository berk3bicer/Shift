using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Authorization;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;
using Shift.Domain.Entities;

namespace Shift.Application.Features.Stock;

// Id null = yeni taslak. Yalnız taslak değişir; gönderilen sipariş olduğu gibi kalır.
public record SaveStockOrderCommand(Guid? Id, Guid BranchId, Guid SupplierId, IReadOnlyList<StockOrderInput> Lines, DateOnly? ExpectedOn, string? Note)
    : IRequest<Guid>;
public record StockOrderInput(Guid ItemId, decimal Quantity);

// Shiftle tedarikçiye kendisi bir şey yollamaz: kişi metni WhatsApp'tan ya da e-postayla gönderir, burada yalnız işaretlenir.
public record SendStockOrderCommand(Guid Id) : IRequest;

// Seen: ekranın bildiği teslimat sayısı; arada biri işlediyse aynı mal iki kez yazılmaz.
// Close: kalan gelmeyecek, sipariş kapansın.
public record ReceiveStockOrderCommand(Guid Id, int Seen, IReadOnlyList<StockReceiptLine> Lines, bool Close) : IRequest<StockReceiptResult>;
public record StockReceiptLine(Guid LineId, decimal Quantity);
public record StockReceiptResult(StockOrderStatus Status, int ResolvedNotes);

// Taslağı siler, gönderilmiş siparişi iptal eder.
public record CancelStockOrderCommand(Guid Id) : IRequest;

public class SaveStockOrderValidator : AbstractValidator<SaveStockOrderCommand>
{
    public SaveStockOrderValidator()
    {
        RuleFor(x => x.Lines).Must(l => l is { Count: >= 1 and <= 200 }).WithMessage("Siparişe en az bir ürün ekle.");
        RuleFor(x => x.Lines).Must(l => l is null || l.Select(x => x.ItemId).Distinct().Count() == l.Count).WithMessage("Aynı ürün iki kez yazılmış.");
        RuleForEach(x => x.Lines).Must(l => StockRules.ValidQuantity(l.Quantity)).WithMessage("Sipariş miktarı sıfırdan büyük, en çok iki ondalıklı olmalı.");
        RuleFor(x => x.Note).MaximumLength(300).WithMessage("Not en çok 300 karakter olabilir.");
    }
}

public class ReceiveStockOrderValidator : AbstractValidator<ReceiveStockOrderCommand>
{
    public ReceiveStockOrderValidator()
    {
        RuleFor(x => x.Lines).NotNull().WithMessage("Gelen ürünleri yaz.");
        RuleFor(x => x).Must(x => x.Close || x.Lines is null || x.Lines.Count > 0).WithMessage("En az bir ürünün gelen miktarını yaz.");
        RuleFor(x => x.Lines).Must(l => l is null || l.Select(x => x.LineId).Distinct().Count() == l.Count).WithMessage("Aynı ürün iki kez yazılmış.");
        RuleForEach(x => x.Lines).Must(l => StockRules.ValidQuantity(l.Quantity)).WithMessage("Gelen miktar sıfırdan büyük, en çok iki ondalıklı olmalı.");
    }
}

public class StockOrderHandlers : IRequestHandler<SaveStockOrderCommand, Guid>, IRequestHandler<SendStockOrderCommand>,
    IRequestHandler<ReceiveStockOrderCommand, StockReceiptResult>, IRequestHandler<CancelStockOrderCommand>
{
    private readonly IShiftDbContext _db;
    private readonly ICurrentUserProvider _currentUser;

    public StockOrderHandlers(IShiftDbContext db, ICurrentUserProvider currentUser)
    {
        _db = db;
        _currentUser = currentUser;
    }

    public async Task<Guid> Handle(SaveStockOrderCommand r, CancellationToken ct)
    {
        if (!await _db.Suppliers.AnyAsync(s => s.Id == r.SupplierId && s.BranchId == r.BranchId && s.IsActive, ct))
            throw new InvalidOperationException("Tedarikçi bulunamadı.");
        if (r.ExpectedOn < DateOnly.FromDateTime(BusinessTime.Now())) throw new InvalidOperationException("Teslimat günü geçmişte olamaz.");
        var ids = r.Lines.Select(l => l.ItemId).ToList();
        var items = await _db.StockItems.Where(i => i.BranchId == r.BranchId && i.IsActive && ids.Contains(i.Id)).ToDictionaryAsync(i => i.Id, ct);
        if (items.Count != ids.Count) throw new InvalidOperationException("Siparişteki bir ürün artık listede yok. Sayfayı yenile.");

        StockOrder order;
        if (r.Id is { } id)
        {
            order = await _db.StockOrders.Include(o => o.Lines).FirstOrDefaultAsync(o => o.Id == id && o.BranchId == r.BranchId, ct)
                ?? throw new KeyNotFoundException("Sipariş bulunamadı.");
            if (order.Status != StockOrderStatus.Draft) throw new InvalidOperationException("Gönderilen sipariş değiştirilemez.");
            _db.StockOrderLines.RemoveRange(order.Lines);
            order.UpdatedAt = DateTime.UtcNow;
        }
        else
        {
            var last = await _db.StockOrders.Where(o => o.BranchId == r.BranchId).MaxAsync(o => (int?)o.Number, ct) ?? 0;
            _db.StockOrders.Add(order = new StockOrder { BranchId = r.BranchId, Number = last + 1, CreatedByUserId = _currentUser.GetUserId() });
        }
        (order.SupplierId, order.ExpectedOn, order.Note) = (r.SupplierId, r.ExpectedOn, string.IsNullOrWhiteSpace(r.Note) ? null : r.Note.Trim());
        _db.StockOrderLines.AddRange(r.Lines.Select((l, n) =>
        {
            var i = items[l.ItemId];
            return new StockOrderLine { OrderId = order.Id, ItemId = i.Id, Position = n, Name = i.Name, Unit = i.Unit, PackName = i.PackName, PackSize = i.PackSize, Quantity = l.Quantity };
        }));
        await _db.SaveChangesAsync(ct);
        return order.Id;
    }

    public async Task Handle(SendStockOrderCommand r, CancellationToken ct)
    {
        var order = await FindAsync(r.Id, ct);
        if (order.Status is StockOrderStatus.Sent or StockOrderStatus.Partial) return;   // iki kez basıldı
        if (order.Status != StockOrderStatus.Draft) throw new InvalidOperationException("Bu sipariş kapanmış.");
        (order.Status, order.SentAt, order.UpdatedAt) = (StockOrderStatus.Sent, DateTime.UtcNow, DateTime.UtcNow);
        await _db.SaveChangesAsync(ct);
    }

    public async Task<StockReceiptResult> Handle(ReceiveStockOrderCommand r, CancellationToken ct)
    {
        var me = await AccessScope.LoadAsync(_db, _currentUser, ct);
        var order = await _db.StockOrders.Include(o => o.Lines).ThenInclude(l => l.Item).FirstOrDefaultAsync(o => o.Id == r.Id, ct)
            ?? throw new KeyNotFoundException("Sipariş bulunamadı.");
        if (!StockRules.Waiting.Contains(order.Status)) throw new InvalidOperationException("Bu sipariş mal beklemiyor. Sayfayı yenile.");
        if (order.Receipts != r.Seen) throw new InvalidOperationException("Bu siparişe az önce başka biri mal işledi. Sayfayı yenileyip kalanı kontrol et.");

        var arrived = new HashSet<string>();
        foreach (var input in r.Lines)
        {
            var line = order.Lines.FirstOrDefault(l => l.Id == input.LineId) ?? throw new InvalidOperationException("Ürün bu siparişte yok.");
            line.Received += input.Quantity;   // fazla gelen mal da stoktadır
            StockRules.Apply(_db, line.Item, StockMovementKind.Received, input.Quantity, me.UserId, orderId: order.Id);
            arrived.Add(SearchText.Fold(line.Item.Name));
        }
        if (r.Lines.Count > 0) order.Receipts++;

        if (order.Lines.All(l => l.Received >= l.Quantity)) order.Status = StockOrderStatus.Received;
        else if (!r.Close) order.Status = StockOrderStatus.Partial;
        else order.Status = order.Lines.Any(l => l.Received > 0) ? StockOrderStatus.Received : StockOrderStatus.Cancelled;
        if (order.Status is StockOrderStatus.Received or StockOrderStatus.Cancelled) order.ClosedAt = DateTime.UtcNow;
        order.UpdatedAt = DateTime.UtcNow;

        // Ekip "bitti" diye yazmıştı, ürün geldi: defterdeki not kapanır.
        var notes = (await StockRules.OpenSupplyNotes(_db, order.BranchId, me).ToListAsync(ct)).Where(n => arrived.Contains(SearchText.Fold(n.Subject))).ToList();
        foreach (var n in notes) (n.ResolvedAt, n.ResolvedByUserId) = (DateTime.UtcNow, me.UserId);

        await _db.SaveChangesAsync(ct);
        return new StockReceiptResult(order.Status, notes.Count);
    }

    public async Task Handle(CancelStockOrderCommand r, CancellationToken ct)
    {
        var order = await FindAsync(r.Id, ct);
        if (order.Status == StockOrderStatus.Draft) _db.StockOrders.Remove(order);
        else if (order.Status == StockOrderStatus.Sent) (order.Status, order.ClosedAt, order.UpdatedAt) = (StockOrderStatus.Cancelled, DateTime.UtcNow, DateTime.UtcNow);
        else if (order.Status == StockOrderStatus.Partial) throw new InvalidOperationException("Bir kısmı gelen sipariş iptal edilmez. Kalan gelmeyecekse siparişi kapat.");
        else return;
        await _db.SaveChangesAsync(ct);
    }

    private async Task<StockOrder> FindAsync(Guid id, CancellationToken ct)
        => await _db.StockOrders.Include(o => o.Lines).FirstOrDefaultAsync(o => o.Id == id, ct) ?? throw new KeyNotFoundException("Sipariş bulunamadı.");
}
