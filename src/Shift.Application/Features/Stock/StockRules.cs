using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Authorization;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;
using Shift.Application.Features.ShiftNotes;
using Shift.Domain.Entities;

namespace Shift.Application.Features.Stock;

public enum StockState { Unknown = 0, Ok = 1, Low = 2, Out = 3 }

// Stok hesabı tek yerde: durum, önerilen miktar ve stoğu değiştiren hareket.
public static class StockRules
{
    public const decimal MaxQuantity = 100_000m;
    public static readonly StockOrderStatus[] Waiting = [StockOrderStatus.Sent, StockOrderStatus.Partial];

    public static StockState State(decimal? onHand, decimal min) => onHand switch
    {
        null => StockState.Unknown,
        <= 0 => StockState.Out,
        { } q when min > 0 && q <= min => StockState.Low,
        _ => StockState.Ok
    };

    public static bool NeedsOrder(StockState s) => s is StockState.Low or StockState.Out;

    // Hedefe tamamlayan miktar; yoldaki mal düşülür, koliyle alınan ürün tam koliye yuvarlanır.
    // Hiç sayılmamış üründe ne kadar eksik olduğu bilinmez, öneri verilmez.
    public static decimal Suggest(decimal? onHand, decimal onOrder, decimal par, decimal? packSize)
    {
        if (onHand is not { } have) return 0;
        var missing = par - have - onOrder;
        if (missing <= 0) return 0;
        return packSize is { } pack and > 0 ? Math.Ceiling(missing / pack) * pack : missing;
    }

    public static bool ValidQuantity(decimal q) => q is > 0 and <= MaxQuantity && decimal.Round(q, 2) == q;
    public static bool ValidLevel(decimal q) => q is >= 0 and <= MaxQuantity && decimal.Round(q, 2) == q;

    public static string? Clean(string? text)
    {
        var t = string.Join(' ', (text ?? "").Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries));
        return t.Length == 0 ? null : t;
    }

    // Sahip her şubeye yetkilidir; gelen kimliğin gerçekten bu işletmenin şubesi olduğuna burada bakılır.
    public static async Task BranchExistsAsync(IShiftDbContext db, Guid branchId, CancellationToken ct)
    {
        if (!await db.Branches.AnyAsync(b => b.Id == branchId, ct)) throw new InvalidOperationException("Şube bulunamadı.");
    }

    // Stoğu değiştirir ve hareketi yazar. Eldeki miktar sıfırın altına inmez: Delta gerçekten düşen kadardır.
    public static void Apply(IShiftDbContext db, StockItem item, StockMovementKind kind, decimal quantity, Guid userId,
        string? note = null, Guid? orderId = null)
    {
        var before = item.OnHand ?? 0;
        var after = kind switch
        {
            StockMovementKind.Count => quantity,
            StockMovementKind.Received => before + quantity,
            _ => Math.Max(0, before - quantity)
        };
        item.OnHand = after;
        item.UpdatedAt = DateTime.UtcNow;
        if (kind == StockMovementKind.Count) (item.CountedAt, item.CountedByUserId) = (DateTime.UtcNow, userId);
        db.StockMovements.Add(new StockMovement
        {
            ItemId = item.Id, Kind = kind, Delta = after - before, After = after, Note = note, OrderId = orderId, CreatedByUserId = userId
        });
    }

    // Yolda olan miktar: gönderilmiş siparişlerde henüz gelmeyen.
    public static async Task<Dictionary<Guid, decimal>> OnOrderAsync(IShiftDbContext db, Guid branchId, CancellationToken ct)
        => (await db.StockOrderLines.Where(l => l.Order.BranchId == branchId && Waiting.Contains(l.Order.Status) && l.Quantity > l.Received)
                .Select(l => new { l.ItemId, Left = l.Quantity - l.Received }).ToListAsync(ct))
            .GroupBy(l => l.ItemId).ToDictionary(g => g.Key, g => g.Sum(l => l.Left));

    // Defterde "biten ürün" diye yazılmış ve hâlâ açık notlar (kişinin görebildikleri).
    public static IQueryable<ShiftNote> OpenSupplyNotes(IShiftDbContext db, Guid branchId, AccessScope me)
        => db.ShiftNotes.Where(n => n.BranchId == branchId && n.Category == NoteCategory.Supply && n.ResolvedAt == null && n.Subject != null).VisibleTo(me);

    // Yeni azalan ürünler tek bildirimde, stoğa bakanlara. Zaten azalmış olan yeniden haber vermez.
    public static async Task TellLowAsync(IShiftDbContext db, Guid branchId, Guid byUserId, IReadOnlyList<string> names, CancellationToken ct)
    {
        if (names.Count == 0) return;
        var shown = string.Join(", ", names.Take(3)) + (names.Count > 3 ? $" ve {names.Count - 3} ürün daha" : "");
        await Notifier.AddToManagersAsync(db, branchId, byUserId, Permission.Stock, NotificationType.StockLow,
            $"Azalan ya da biten ürün: {shown}.", null, ct);
    }
}
