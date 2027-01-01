using Shift.Domain.Entities;
using static Shift.Application.Features.Setup.Sectors.Pack;

namespace Shift.Application.Features.Setup.Sectors;

// Sektörü listede olmayan işletme ve her pakette ortak olan kartlar.
internal static class GeneralPack
{
    public static readonly PackCard FirstDay = Card("İlk gün: işletmeyi tanı", 1,
        "Giriş, soyunma yeri, depo ve tuvaleti gez.",
        "Ekiple tanış, vardiya sorumlusunun kim olduğunu öğren.",
        "Şalter, yangın tüpü ve ilk yardım dolabının yerini gör.",
        "Telefonundan giriş ve çıkışın nasıl yapıldığını öğren.");

    public static readonly PackCard Complaint = Card("Şikâyet gelince", 6,
        "Sözünü kesme, ne olduğunu sonuna kadar dinle.",
        "Yapamayacağın şeye söz verme.",
        "Çözemiyorsan vardiya sorumlusunu çağır.",
        "Olanı ad yazmadan vardiya defterine yaz.");

    public static readonly PackCard Delivery = Card("Teslimat alma", 4,
        "İrsaliyeyi al, ürünleri tek tek say.",
        "Hasarlı ya da tarihi yakın olanı ayır.",
        "Eksiği irsaliyeye yazdır, vardiya defterine not düş.",
        "Eskiyi öne al, yeniyi arkaya yerleştir.");

    public static readonly PackCard Hygiene = Card("El yıkama ve hijyen", 1,
        "Saçını topla, iş kıyafetini giy, takılarını çıkar.",
        "Ellerini sabunla, parmak aralarını atlamadan yıka.",
        "Tek kullanımlık havluyla kurula.",
        "Çöp, para ya da telefona dokununca yeniden yıka.");

    public static readonly PackList Toilets = During("Tuvalet kontrolü", null,
        "Sabun ve kâğıdı tamamla", "Lavabo ve zemini temizle", "Çöpü boşalt");

    public static readonly SectorPack Pack = new(BusinessType.Other, "Diğer", SectorGroup.Other, "09:00", "18:00",
        ["Vardiya sorumlusu", "Çalışan"],
        [
            Open("Açılış listesi", null,
                "Işıkları ve cihazları aç, çalıştığını gör", "Dünden kalan notları oku", "Çalışma alanını gez, eksikleri yaz", "Girişi temizle"),
            Close("Kapanış listesi", null,
                "Açık kalması gerekmeyen cihazları kapat", "Çalışma alanını topla ve temizle", "Çöpleri çıkar", "Yarına kalan işleri nota yaz", "Işık ve alarmı kontrol et, kapıyı kilitle"),
            Toilets,
        ],
        [
            new("Depoyu düzenle", TaskCategory.Cleaning), new("Eksik malzeme listesini çıkar", TaskCategory.Supply), new("Arızalı cihaz için servis ara", TaskCategory.Technical),
        ],
        [FirstDay, Complaint]);
}
