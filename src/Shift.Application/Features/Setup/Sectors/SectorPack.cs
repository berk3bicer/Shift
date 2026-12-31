using Shift.Domain.Entities;

namespace Shift.Application.Features.Setup.Sectors;

// Sektöre göre hazır kurulum. İçerik koddadır, veritabanında değil: uygulanınca işletmenin kendi
// pozisyonuna, listesine, görevine ve kartına KOPYALANIR. Sonra paket değişse de işletmeninki değişmez.
public enum SectorGroup { Food = 0, Sales = 1, Service = 2, Care = 3, Operations = 4, Other = 5 }

public record SectorPack(
    BusinessType Type, string Name, SectorGroup Group,
    string Opens, string Closes,                    // "İlk haftanı kur" penceresinin başlangıç saatleri; eşitse 24 saat açık
    IReadOnlyList<string> Positions,                // sıra önemli: renk ve ilk hafta önerisi buradan
    IReadOnlyList<PackList> Lists,
    IReadOnlyList<PackTask> Tasks,
    IReadOnlyList<PackCard> Cards,
    string? Note = null);                           // kurulum ekranında bir cümle uyarı

// Position: paketteki pozisyonun adı; null = o vardiyadaki herkes. Days: Checklist.Days ile aynı.
public record PackList(string Name, ChecklistType Type, string? Position, int Days, bool InLogbook, IReadOnlyList<PackItem> Items);

// Sınır (en az, en çok) bilerek yok: doğru değeri işletme ya da danışmanı bilir. Fotoğraf maddesi de yok: pilotta yükleme kapalı.
public record PackItem(string Text, string? Unit = null)
{
    public static implicit operator PackItem(string text) => new(text);
}

public record PackTask(string Title, TaskCategory Category, string? Position = null);

public record PackCard(string Title, int? Day, IReadOnlyList<string> Steps, bool NeededOnShift = false, string? Position = null);

public static class SectorCatalog
{
    public static readonly IReadOnlyList<SectorPack> All =
    [
        FoodPacks.Restaurant, FoodPacks.Cafe, FoodPacks.FastFood, FoodPacks.Bakery,
        SalesPacks.Store, SalesPacks.Market, SalesPacks.FuelStation,
        ServicePacks.Hotel, ServicePacks.Beauty, ServicePacks.Gym,
        CarePacks.Clinic, CarePacks.CareHome,
        OperationsPacks.Cleaning, OperationsPacks.Security, OperationsPacks.Production, OperationsPacks.Logistics,
        GeneralPack.Pack,
    ];

    private static readonly Dictionary<BusinessType, SectorPack> ByType = All.ToDictionary(p => p.Type);

    // Eski kayıtların geniş alanları (yeme içme, sağlık-spor-bakım, hizmet) en yakın pakete düşer.
    public static SectorPack For(BusinessType type) => ByType.GetValueOrDefault(type)
        ?? (type == BusinessType.FoodService ? FoodPacks.Restaurant : GeneralPack.Pack);
}

// Paket dosyalarının kısa yazımı.
internal static class Pack
{
    public const int EveryDay = 127, Monday = 1, Wednesday = 4, Friday = 16;

    public static PackItem Num(string text, string unit) => new(text, unit);
    public static PackList Open(string name, string? position, params PackItem[] items) => new(name, ChecklistType.Opening, position, EveryDay, false, items);
    public static PackList Close(string name, string? position, params PackItem[] items) => new(name, ChecklistType.Closing, position, EveryDay, false, items);
    public static PackList During(string name, string? position, params PackItem[] items) => new(name, ChecklistType.Custom, position, EveryDay, false, items);
    public static PackList Weekly(int day, string name, string? position, params PackItem[] items) => new(name, ChecklistType.Custom, position, day, false, items);
    public static PackList Log(PackList list) => list with { InLogbook = true };
    public static PackCard Card(string title, int? day, params string[] steps) => new(title, day, steps);
    public static PackCard Needed(string title, int? day, string? position, params string[] steps) => new(title, day, steps, true, position);
}
