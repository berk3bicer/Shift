using Shift.Domain.Common;

namespace Shift.Domain.Entities;

// Stok ve sipariş. Her şubenin ürünü, tedarikçisi ve hedefi kendine aittir (başka şubeden kopyalanabilir).
// Fiyat ve tutar bilerek yok: modül operasyon içindir, para işi pilotta kapalıdır.

// Yalnız firmanın iletişimi tutulur, kişi adı istenmez.
public class Supplier : BaseEntity, ITenantEntity
{
    public Guid TenantId { get; set; }
    public Guid BranchId { get; set; }
    public Branch Branch { get; set; } = null!;

    public string Name { get; set; } = string.Empty;
    public string? Phone { get; set; }
    public string? Email { get; set; }
    public int DeliveryDays { get; set; }   // 0. bit Pazartesi … 6. bit Pazar (Checklist.Days ile aynı); 0 = belli değil
    public string? Note { get; set; }
    public bool IsActive { get; set; } = true;
}

public class StockItem : BaseEntity, ITenantEntity
{
    public Guid TenantId { get; set; }
    public Guid BranchId { get; set; }
    public Branch Branch { get; set; } = null!;
    public Guid? SupplierId { get; set; }
    public Supplier? Supplier { get; set; }

    public string Name { get; set; } = string.Empty;
    public string? Group { get; set; }          // "Soğuk dolap", "Kuru depo": sayarken gezilen yer
    public string Unit { get; set; } = string.Empty;   // kg, lt, adet… bütün miktarlar bu birimdedir
    public string? PackName { get; set; }       // koli, çuval; yalnız siparişte kolaylık
    public decimal? PackSize { get; set; }      // bir kolide kaç birim var

    public decimal MinLevel { get; set; }       // buna inince "azaldı"; 0 = uyarma
    public decimal ParLevel { get; set; }       // sipariş buraya tamamlar; 0 = öneri yok

    public decimal? OnHand { get; set; }        // null = hiç sayılmadı
    public DateTime? CountedAt { get; set; }    // son sayım
    public Guid? CountedByUserId { get; set; }
    public User? CountedByUser { get; set; }

    public bool IsActive { get; set; } = true;
}

// Stoğu değiştiren her olay. Değiştirilmez, silinmez; OnHand bunların son hâlidir.
public class StockMovement : BaseEntity, ITenantEntity
{
    public Guid TenantId { get; set; }
    public Guid ItemId { get; set; }
    public StockItem Item { get; set; } = null!;

    public StockMovementKind Kind { get; set; }
    public decimal Delta { get; set; }
    public decimal After { get; set; }
    public string? Note { get; set; }
    public Guid? OrderId { get; set; }
    public StockOrder? Order { get; set; }
    public Guid? CreatedByUserId { get; set; }
    public User? CreatedByUser { get; set; }
}

public enum StockMovementKind
{
    Count = 0,      // Sayım
    Received = 1,   // Mal geldi
    Waste = 2       // Fire
}

public class StockOrder : BaseEntity, ITenantEntity
{
    public Guid TenantId { get; set; }
    public Guid BranchId { get; set; }
    public Branch Branch { get; set; } = null!;
    public Guid SupplierId { get; set; }
    public Supplier Supplier { get; set; } = null!;

    public int Number { get; set; }             // şubede 1'den başlar
    public StockOrderStatus Status { get; set; }
    public DateOnly? ExpectedOn { get; set; }
    public string? Note { get; set; }           // tedarikçiye giden metne eklenir

    public Guid? CreatedByUserId { get; set; }
    public User? CreatedByUser { get; set; }
    public DateTime? SentAt { get; set; }
    public DateTime? ClosedAt { get; set; }
    public int Receipts { get; set; }           // kaç kez mal işlendi; aynı teslimat iki kez yazılmasın

    public List<StockOrderLine> Lines { get; set; } = [];
}

// Ürün adı ve birimi sipariş anındaki hâliyle durur; ürün sonradan değişse de eski sipariş değişmez.
public class StockOrderLine : BaseEntity, ITenantEntity
{
    public Guid TenantId { get; set; }
    public Guid OrderId { get; set; }
    public StockOrder Order { get; set; } = null!;
    public Guid ItemId { get; set; }
    public StockItem Item { get; set; } = null!;

    public int Position { get; set; }
    public string Name { get; set; } = string.Empty;
    public string Unit { get; set; } = string.Empty;
    public string? PackName { get; set; }
    public decimal? PackSize { get; set; }
    public decimal Quantity { get; set; }
    public decimal Received { get; set; }
}

public enum StockOrderStatus
{
    Draft = 0,
    Sent = 1,
    Partial = 2,     // bir kısmı geldi, kalanı bekleniyor
    Received = 3,
    Cancelled = 4
}
