using Shift.Domain.Entities;
using static Shift.Application.Features.Setup.Sectors.Pack;

namespace Shift.Application.Features.Setup.Sectors;

internal static class SalesPacks
{
    private static readonly PackCard Till = Needed("Kasa", 2, "Kasiyer",
        "Müşteriyi selamla, ürünleri tek tek okut.", "Tutarı söyle, ödemeyi al.", "Para üstünü sayarak ver, fişi uzat.", "Kasada açık olursa hemen vardiya sorumlusuna söyle.");

    public static readonly SectorPack Store = new(BusinessType.Retail, "Mağaza", SectorGroup.Sales, "10:00", "22:00",
        ["Satış danışmanı", "Kasiyer", "Depo", "Mağaza müdürü"],
        [
            Open("Mağaza açılışı", null,
                "Girişte kırık ya da zorlama izi var mı bak", "Işık, klima, müzik ve ekranları aç", "Vitrini ve dış camı kontrol et", "Reyonları düzelt, eksik bedenleri tamamla",
                "Deneme kabinlerini boşalt ve temizle", "Fiyat ve kampanya etiketlerini kontrol et", "Ekiple günün işini konuş"),
            Open("Kasa açılışı", "Kasiyer", Num("Kasa açılış tutarı", "TL"), "Kasa, fiş ve kart cihazının çalıştığını gör", "Poşet ve fiş rulosunu tamamla"),
            Close("Kasa kapanışı", "Kasiyer", Num("Kasa kapanış tutarı", "TL"), Num("Kart toplamı", "TL"), "Gün sonu raporunu al, farkı nota yaz", "Parayı kasaya kilitle"),
            Close("Mağaza kapanışı", null,
                "Kabinleri, tuvaleti ve depoyu gez, içeride kimse kalmasın", "Dağılan ürünleri yerine koy", "Zemini ve aynaları temizle", "Çöpleri çıkar",
                "Yarına kalan işleri nota yaz", "Işık ve alarmı kontrol et, kapıyı kilitle"),
            Weekly(Monday, "Haftalık reyon sayımı", "Satış danışmanı", "Çok satan ürünleri say", "Depoda olup reyonda olmayanı çıkar", "Hasarlı ve etiketsiz ürünleri ayır"),
        ],
        [
            new("Vitrini değiştir", TaskCategory.Service, "Satış danışmanı"), new("Gelen kolileri aç ve etiketle", TaskCategory.Supply, "Depo"),
            new("Sezon sonu ürünlerini ayır", TaskCategory.Service), new("İade ürünleri gönderime hazırla", TaskCategory.Supply, "Depo"),
        ],
        [
            GeneralPack.FirstDay,
            Needed("Müşteri karşılama", 2, "Satış danışmanı", "Göz teması kur, selam ver.", "Ne aradığını sor, sözünü kesmeden dinle.", "Bilmediğin şeyi tahmin etme, sor.", "Beden ya da renk yoksa depoya ve diğer şubeye bak."),
            Till,
            Card("Teslimat alma", 4, "İrsaliyeyi al, kolileri tek tek say.", "Hasarlı koliyi ayır, sürücünün yanında yaz.", "Eksiği irsaliyeye yazdır, vardiya defterine not düş.", "Ürünü etiketle, depodaki yerine koy."),
            Card("İade ve değişim", 5, "Fişi ya da faturayı iste.", "Ürünün durumuna ve etiketine bak.", "Kuralı sakin anlat, tartışma.", "Karar veremiyorsan vardiya sorumlusunu çağır."),
            GeneralPack.Complaint,
        ]);

    public static readonly SectorPack Market = new(BusinessType.Market, "Market", SectorGroup.Sales, "08:00", "22:00",
        ["Kasiyer", "Reyon görevlisi", "Şarküteri", "Depo"],
        [
            Open("Açılış listesi", null,
                "Işıkları, kasaları ve teraziyi aç", "Meyve sebzeyi ayıkla, bozulanı ayır", "Ekmek ve süt teslimatını say", "Reyonlardaki boşlukları doldur", "Etiket ile kasa fiyatını birkaç üründe karşılaştır", "Girişi ve sepetleri temizle"),
            Close("Kapanış listesi", null,
                "Açık soğutucuların perdesini indir, vitrinleri kapat", "Şarküteri tezgâhını ve dilimleme makinesini temizle", "Zemini temizle, çöpleri çıkar", Num("Kasa kapanış tutarı", "TL"), "Dolapların çalıştığını son kez gör", "Işık ve alarmı kontrol et, kapıyı kilitle"),
            Log(Open("Sabah sıcaklık kaydı", null, Num("Süt dolabı", "°C"), Num("Et ve şarküteri dolabı", "°C"), Num("Derin dondurucu", "°C"))),
            Log(Close("Akşam sıcaklık kaydı", null, Num("Süt dolabı", "°C"), Num("Et ve şarküteri dolabı", "°C"), Num("Derin dondurucu", "°C"))),
            Weekly(Wednesday, "Son kullanma tarihi taraması", "Reyon görevlisi", "Süt ve yoğurt", "Et ve şarküteri", "Paketli gıda", "İçecek", "Tarihi yaklaşanları öne al, geçenleri satıştan kaldır"),
        ],
        [
            new("Kampanya etiketlerini değiştir", TaskCategory.Service, "Reyon görevlisi"), new("Reyon altlarını temizle", TaskCategory.Cleaning, "Reyon görevlisi"),
            new("İade edilecek ürünleri ayır", TaskCategory.Supply, "Depo"), new("Dondurucunun buzunu çöz", TaskCategory.Technical),
        ],
        [
            GeneralPack.FirstDay, GeneralPack.Hygiene, Till,
            Needed("Reyon doldurma", 3, "Reyon görevlisi", "Eskiyi öne al, yeniyi arkaya koy.", "Etiketi ürünle ve fiyatla karşılaştır.", "Hasarlı ve tarihi yakın ürünü ayır.", "Koridorda koli bırakma."),
            GeneralPack.Delivery, GeneralPack.Complaint,
        ]);

    public static readonly SectorPack FuelStation = new(BusinessType.FuelStation, "Akaryakıt istasyonu", SectorGroup.Sales, "07:00", "07:00",
        ["Pompa görevlisi", "Market kasiyeri", "Vardiya amiri", "Yıkama"],
        [
            Open("Sabah devri", null,
                "Pompa sayaçlarını nota yaz", Num("Devralınan kasa", "TL"), "Kart ve yazarkasa cihazlarının çalıştığını gör", "Geceden kalan notları oku", "Saha, pompa ve yağ lekelerini kontrol et", "Yangın tüplerinin yerinde olduğunu gör"),
            Close("Gece devri", null,
                "Pompa sayaçlarını nota yaz", Num("Devredilen kasa", "TL"), "Satış raporu ile kasayı karşılaştır, farkı nota yaz", "Saha ışıklarını kontrol et", "Sonraki vardiyaya not bırak"),
            During("Saha turu", "Pompa görevlisi", "Pompa ve tabancalarda sızıntı var mı bak", "Yere dökülen yakıtı hemen temizle", "Kova, eldiven ve kâğıt havluyu tamamla", "Çöpleri boşalt"),
            Open("Tank ölçümü", "Vardiya amiri", Num("Benzin", "litre"), Num("Motorin", "litre"), Num("LPG", "%")),
            GeneralPack.Toilets,
        ],
        [
            new("Yakıt siparişini ver", TaskCategory.Supply, "Vardiya amiri"), new("Market reyonunu doldur", TaskCategory.Service, "Market kasiyeri"),
            new("Pompaları ve tabelayı yıka", TaskCategory.Cleaning, "Pompa görevlisi"), new("Yıkama makinesinin bakımını yaptır", TaskCategory.Technical, "Yıkama"),
        ],
        [
            GeneralPack.FirstDay,
            Needed("Yakıt verme", 2, "Pompa görevlisi", "Motorun kapalı olduğunu gör, sigara ve telefona izin verme.", "Yakıt türünü müşteriye sor ve tekrar et.", "Dolum bitmeden başından ayrılma.", "Kapağı kapat, tutarı söyle."),
            Needed("Dökülme ve yangın", 3, null, "Acil durdurma düğmesinin yerini öğren.", "Dökülünce satışı durdur, sahayı boşalt.", "Yangında ya da büyük dökülmede 112'yi ara, vardiya amirine haber ver.", "Küçük dökülmeyi emici malzemeyle kapat."),
            GeneralPack.Complaint,
        ],
        "Otogaz dolumunu yalnız LPG belgesi olan yapsın. Tank ölçümü resmî kayıtların yerine geçmez.");
}
