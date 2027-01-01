using Shift.Domain.Entities;
using static Shift.Application.Features.Setup.Sectors.Pack;

namespace Shift.Application.Features.Setup.Sectors;

// Yeme içme. Açılış ve kapanış maddelerinin kaynağı: İngiltere Gıda Standartları Kurumu'nun
// "Safer Food Better Business" açılış/kapanış kontrolleri (Türkçe basımı) ve yaygın salon işleri.
internal static class FoodPacks
{
    private static readonly PackItem[] Fridges = [Num("Soğuk dolap", "°C"), Num("Vitrin dolabı", "°C"), Num("Derin dondurucu", "°C")];

    private static PackList Morning(string position) => Log(Open("Sabah sıcaklık kaydı", position, Fridges));
    private static PackList Evening(string position) => Log(Close("Akşam sıcaklık kaydı", position, Fridges));

    // Resmî bir form değildir; işletme denetçinin baktığı maddeleri kendi ekler.
    private static readonly PackList PreAudit = Log(Weekly(Friday, "Ön denetim", null,
        "Son kullanma tarihlerini kontrol et", "Açılmış ürünlerin etiketini kontrol et", Num("Soğuk dolap", "°C"), Num("Derin dondurucu", "°C"),
        "Ürünlerin yerinde ve düzgün istiflendiğini kontrol et", "Çiğ ve pişmiş ürünlerin ayrı durduğunu kontrol et",
        "El yıkama lavabosunda sabun ve havluyu tamamla", "Çöp kovalarının temiz ve kapalı olduğunu kontrol et",
        "Hijyen eğitimi belgelerinin işyerinde olduğunu gör", "Yangın tüpünün kontrol tarihine bak"));

    // Alerji, adla yan yana gelince sağlık verisidir: sipariş fişinde kalır, Shiftle'a yazılmaz.
    private const string CustomerNote = "Listelere ve notlara müşterinin adını, telefonunu ya da alerjisini yazma. Alerji notu sipariş fişinde kalsın.";

    private static readonly PackCard Allergen = Card("Alerjen sorulunca", 3,
        "Tahmin etme, içerik listesine bak.", "Listede yoksa mutfağa sor.", "Emin değilsen \"bilmiyorum\" de, ürünü önerme.", "Alerji notunu sipariş fişine yaz.");

    public static readonly SectorPack Restaurant = new(BusinessType.Restaurant, "Restoran", SectorGroup.Food, "10:00", "23:00",
        ["Garson", "Aşçı", "Kasiyer", "Komi", "Bulaşık"],
        [
            Open("Mutfak açılışı", "Aşçı",
                "Ocak, fırın ve davlumbazı aç, çalıştığını gör", "Dolap ve dondurucuların çalıştığını kontrol et", "Son kullanma tarihlerine bak, geçeni ayır",
                "Tezgâh, bıçak ve kesme tahtalarının temiz olduğunu gör", "Günün hazırlıklarını tamamla", "Eksik malzemeyi ve bitecek yemeği salona söyle"),
            Open("Salon açılışı", "Garson",
                "Işık, klima ve müziği aç", "Masa ve sandalyeleri sil, masaları kur", "Tuz, peçete ve menüleri tamamla", "Rezervasyonlara bak, masaları ayır",
                "Tuvaletleri kontrol et", "Mutfaktan bitenleri ve günün yemeğini öğren"),
            Close("Mutfak kapanışı", "Aşçı",
                "Kalan yemekleri etiketle, dolaba kaldır", "Tarihi geçenleri at", "Ocak, fırın ve gaz vanasını kapat", "Tezgâh, ızgara ve zemini temizle",
                "Kirli bezleri yıkamaya ayır", "Çöpleri çıkar, yeni poşet tak", "Yarın için eksikleri yaz"),
            Close("Salon ve kasa kapanışı", null,
                "Masaları topla ve sil", "Zemini süpür ve sil", Num("Kasa kapanış tutarı", "TL"), "Klima, müzik ve ekranları kapat", "Işık ve alarmı kontrol et, kapıyı kilitle"),
            Morning("Aşçı"), Evening("Aşçı"), GeneralPack.Toilets, PreAudit,
        ],
        [
            new("Davlumbaz filtrelerini yıka", TaskCategory.Cleaning, "Aşçı"), new("Soğuk dolabı boşalt ve temizle", TaskCategory.Cleaning, "Aşçı"),
            new("Menüleri tek tek sil", TaskCategory.Cleaning, "Garson"), new("Sebze ve et siparişini ver", TaskCategory.Supply), new("Bardak ve tabak sayımı yap", TaskCategory.Service),
        ],
        [
            GeneralPack.FirstDay, GeneralPack.Hygiene,
            Needed("Servis ve sipariş alma", 2, "Garson", "Misafiri karşıla, menüyü ver.", "Siparişi al, geri oku.", "Alerjisi olup olmadığını sor.", "İçeceği önce götür, yemekten sonra masaya uğra."),
            Allergen, GeneralPack.Delivery, GeneralPack.Complaint,
        ],
        CustomerNote);

    public static readonly SectorPack Cafe = new(BusinessType.Cafe, "Kafe", SectorGroup.Food, "08:00", "22:00",
        ["Barista", "Servis", "Kasiyer", "Mutfak"],
        [
            Open("Bar açılışı", "Barista",
                "Kahve makinesini aç, ısınmasını bekle", "Değirmeni ayarla, ilk kahveyi tat", "Süt, şurup ve bardakları tamamla", "Buhar çubuğunu ve süzgeçleri kontrol et", "Süt dolabının çalıştığını gör"),
            Open("Salon açılışı", null,
                "Işık ve müziği aç", "Masaları sil, dış alanı kur", "Vitrini doldur, fiyat etiketlerini koy", Num("Kasa açılış tutarı", "TL"), "Tuvaletleri kontrol et"),
            Close("Bar kapanışı", "Barista",
                "Kahve makinesini ters yıka, süzgeçleri temizle", "Buhar çubuğunun ucunu sök ve temizle", "Değirmen haznesini boşalt ve sil", "Günü geçen açık sütü at, kalanı etiketle", "Yarın için süt ve çekirdek eksiğini yaz"),
            Close("Kapanış listesi", null,
                "Vitrindeki ürünleri kaldır, tarihine bak", "Masaları topla, dış alanı içeri al", "Yerleri ve tezgâhı sil", "Çöpleri çıkar", Num("Kasa kapanış tutarı", "TL"), "Işık ve alarmı kontrol et, kapıyı kilitle"),
            Morning("Barista"), Evening("Barista"), GeneralPack.Toilets, PreAudit,
        ],
        [
            new("Buz makinesini temizle", TaskCategory.Cleaning, "Barista"), new("Değirmen bıçaklarını temizle", TaskCategory.Technical, "Barista"),
            new("Süt ve çekirdek siparişini ver", TaskCategory.Supply), new("Menü tahtasını güncelle", TaskCategory.Service), new("Süt dolabını boşalt ve sil", TaskCategory.Cleaning, "Barista"),
        ],
        [
            GeneralPack.FirstDay, GeneralPack.Hygiene,
            Needed("Espresso ve süt", 3, "Barista", "Süzgeci kurula, kahveyi tart ve bastır.", "Akış süresine bak, çok hızlı ya da yavaşsa söyle.", "Sütü soğuk başlat, elin yanmadan bırak.", "Her kullanımdan sonra buhar çubuğunu sil."),
            Allergen, GeneralPack.Delivery, GeneralPack.Complaint,
        ],
        CustomerNote);

    public static readonly SectorPack FastFood = new(BusinessType.FastFood, "Hızlı servis", SectorGroup.Food, "10:00", "00:00",
        ["Kasiyer", "Mutfak", "Paketleme", "Kurye"],
        [
            Open("Mutfak açılışı", "Mutfak",
                "Izgara ve fritözü aç, ısındığını gör", "Fritöz yağının rengine bak", "Sos ve garnitürleri tamamla", "Son kullanma tarihlerine bak", "Tezgâhları sil, eldiven ve bezleri koy"),
            Open("Kasa ve paket açılışı", "Kasiyer",
                "Kasa ve yemek uygulamalarını aç, sipariş düştüğünü gör", "Menüde biten ürünleri kapat", "Poşet, kutu ve peçeteyi tamamla", Num("Kasa açılış tutarı", "TL")),
            Close("Mutfak kapanışı", "Mutfak",
                "Izgara ve fritözü kapat, soğuyunca temizle", "Yağ soğuyunca süz ya da değiştir", "Kalanları etiketle, dolaba kaldır", "Zemini ve gideri temizle", "Çöpleri çıkar"),
            Close("Kapanış listesi", null,
                "Yemek uygulamalarını kapat", Num("Kasa kapanış tutarı", "TL"), "Salonu topla ve sil", "Yarın için eksikleri yaz", "Gaz, ışık ve alarmı kontrol et, kapıyı kilitle"),
            Morning("Mutfak"), Evening("Mutfak"), GeneralPack.Toilets, PreAudit,
        ],
        [
            new("Fritöz yağını değiştir, eskisini atık yağ bidonuna koy", TaskCategory.Kitchen, "Mutfak"), new("Davlumbaz filtrelerini yıka", TaskCategory.Cleaning, "Mutfak"),
            new("Paket malzemesi siparişini ver", TaskCategory.Supply), new("Kurye çantalarını temizle", TaskCategory.Cleaning, "Kurye"),
        ],
        [
            GeneralPack.FirstDay, GeneralPack.Hygiene,
            Needed("Paket sipariş hazırlama", 2, "Paketleme", "Fişteki ürünleri tek tek say.", "Not ve alerji yazısını oku.", "Sıcağı ve soğuğu ayrı koy.", "Poşeti kapat, fişi üstüne tak."),
            Needed("Fritöz güvenliği", 3, "Mutfak", "Sepeti yavaş indir, ıslak ürün atma.", "Yağ yanarsa su dökme, ısıyı kes, kapağını kapat.", "Yağı soğumadan boşaltma, lavaboya dökme.", "Yağ yangını söndürücüsünün (F sınıfı) yerini öğren."),
            Allergen, GeneralPack.Complaint,
        ],
        CustomerNote);

    public static readonly SectorPack Bakery = new(BusinessType.Bakery, "Fırın ve pastane", SectorGroup.Food, "06:00", "20:00",
        ["Tezgâhtar", "Fırıncı", "Pastacı", "Kasiyer"],
        [
            Open("Üretim başlangıcı", "Fırıncı",
                "Fırını ve mayalama dolabını aç, sıcaklığa geldiğini gör", "Hamur ve malzemeyi üretim listesine göre tart", "Un ve maya tarihine bak", "Tezgâh ve tepsilerin temiz olduğunu gör", "Üretim sırasını ekibe söyle"),
            Open("Tezgâh açılışı", "Tezgâhtar",
                "Vitrini doldur, eskiyi öne al", "Fiyat ve alerjen etiketlerini koy", "Poşet, kutu ve kâğıdı tamamla", Num("Kasa açılış tutarı", "TL"), "Siparişleri kontrol et, saatini yaz"),
            Close("Üretim kapanışı", "Fırıncı",
                "Fırını ve makineleri kapat", "Hamur makinesini ve tezgâhı temizle", "Un tozunu topla", "Yarının hamurunu ve malzemesini hazırla"),
            Close("Tezgâh kapanışı", null,
                "Kalan ürünü say ve ayır", "Kremalı ürünleri dolaba kaldır", "Vitrini boşalt ve sil", Num("Kasa kapanış tutarı", "TL"), "Işık ve alarmı kontrol et, kapıyı kilitle"),
            Morning("Pastacı"), Evening("Pastacı"), PreAudit,
        ],
        [
            new("Un deposunu düzenle", TaskCategory.Cleaning, "Fırıncı"), new("Fırın içini temizle", TaskCategory.Cleaning, "Fırıncı"),
            new("Özel gün siparişlerini listele", TaskCategory.Service, "Tezgâhtar"), new("Un ve maya siparişini ver", TaskCategory.Supply),
        ],
        [
            GeneralPack.FirstDay, GeneralPack.Hygiene,
            Needed("Vitrin ve tezgâh", 2, "Tezgâhtar", "Ekmeği ve tatlıyı ayrı maşayla al.", "Eskiyi öne koy, bayatı ayır.", "Kremalı ürünü dolap dışında bekletme.", "Etiketi ürünle karşılaştır."),
            Allergen,
            Card("Pasta siparişi alma", 4, "Kaç kişilik olduğunu ve teslim gününü sor.", "Üstüne ne yazılacağını harf harf oku.", "Alerjisi olup olmadığını sor.", "Fişi yaz, bir kopyasını pastacıya ver."),
            GeneralPack.Complaint,
        ],
        CustomerNote);
}
