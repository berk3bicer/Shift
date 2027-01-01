using Shift.Domain.Entities;
using static Shift.Application.Features.Setup.Sectors.Pack;

namespace Shift.Application.Features.Setup.Sectors;

internal static class OperationsPacks
{
    public static readonly SectorPack Cleaning = new(BusinessType.Cleaning, "Temizlik hizmeti", SectorGroup.Operations, "07:00", "19:00",
        ["Temizlik görevlisi", "Ekip sorumlusu", "Makine operatörü", "Şoför"],
        [
            Open("İşe çıkış", null,
                "Gidilecek yeri ve özel istekleri oku", "Anahtar ve giriş kartını teslim al", "Arabada bez, eldiven ve kimyasalı tamamla", "Makinenin şarjını ve kablosunu kontrol et"),
            During("Ofis temizliği", "Temizlik görevlisi",
                "Çöpleri boşalt, poşetleri değiştir", "Masa ve yüzeyleri sil, kâğıtlara dokunma", "Kapı kolu ve düğmeleri dezenfekte et", "Mutfak tezgâhını ve lavaboyu temizle", "Zemini süpür ve sil"),
            During("Tuvalet temizliği", "Temizlik görevlisi",
                "Klozet için ayrı, lavabo için ayrı bez kullan", "Ayna ve muslukları sil", "Sabun, kâğıt ve havluyu tamamla", "Zemini sil, kuruyana kadar levha koy"),
            Close("İşten ayrılma", null,
                "Bütün odaları son kez gez", "Işık, su ve pencereleri kontrol et", "Hasar ya da eksik gördüysen yaz", "Bezleri yıkamaya ayır, makineyi temizle", "Kapıyı kilitle, anahtarı teslim et"),
        ],
        [
            new("Cam temizliği", TaskCategory.Cleaning), new("Halı yıkama", TaskCategory.Cleaning, "Makine operatörü"),
            new("Malzeme deposunu say", TaskCategory.Supply, "Ekip sorumlusu"), new("Müşteriyi arayıp memnuniyetini sor", TaskCategory.Service, "Ekip sorumlusu"),
        ],
        [
            GeneralPack.FirstDay,
            Needed("Kimyasal kullanımı", 1, null, "Etiketi oku, yazan oranda sulandır.", "İki ürünü birbirine karıştırma.", "Eldiven tak, odayı havalandır.", "Etiketsiz şişeye ürün koyma."),
            Card("Bez renkleri", 2, "Tuvalet bezini başka yerde kullanma.", "Ekibin renk düzenini öğren.", "Bezi sık durula, kirlenince değiştir.", "Gün sonunda hepsini yıkamaya ayır."),
            Card("Müşterinin yerinde davranış", 2, "Eşyaların yerini değiştirme.", "Gördüğün belgeyi okuma, fotoğraf çekme.", "Bir şey kırılırsa hemen söyle.", "Bulduğun eşyayı ekip sorumlusuna ver."),
        ],
        "Listelere ve notlara müşterinin adını, kapı ya da alarm şifresini yazma.");

    public static readonly SectorPack Security = new(BusinessType.Security, "Güvenlik hizmeti", SectorGroup.Operations, "08:00", "08:00",
        ["Güvenlik görevlisi", "Vardiya amiri", "Kamera operatörü", "Karşılama"],
        [
            Open("Gündüz nöbeti devri", null,
                "Önceki nöbetin notlarını oku", "Telsiz, telefon ve feneri dene", "Kameraların görüntü verdiğini kontrol et", "Anahtarları sayarak teslim al", "Acil numara listesinin yerinde olduğunu gör"),
            Close("Gece nöbeti devri", null,
                "Kapı ve pencereleri kontrol et", "Çevre aydınlatmasını kontrol et", "Anahtarları sayarak teslim et", "Olanları resmî deftere yaz, devir notuna ad ekleme", "Sonraki görevliye sözlü olarak da anlat"),
            During("Devriye turu", "Güvenlik görevlisi",
                "Çevre duvarı ve giriş kapıları", "Otopark", "Depo ve teknik odalar", "Yangın merdiveni ve acil çıkışlar", "Yangın tüpleri yerinde mi", "Gördüğün arızayı yaz"),
            Weekly(Monday, "Haftalık donanım kontrolü", "Vardiya amiri", "Telsiz ve yedek piller", "Kamera kayıtları alınıyor mu", "Alarm denemesi", "Yangın tüplerinin tarihi", "İlk yardım çantası"),
        ],
        [
            new("Arızalı kamera için servis ara", TaskCategory.Technical, "Kamera operatörü"), new("Ziyaretçi kartlarını say", TaskCategory.Service, "Karşılama"),
            new("Nöbet kulübesini temizle", TaskCategory.Cleaning), new("Aydınlatma arızalarını bildir", TaskCategory.Technical),
        ],
        [
            GeneralPack.FirstDay,
            Card("Telsiz konuşması", 1, "Bas, bir saniye bekle, konuş.", "Önce kime, sonra kim olduğunu söyle.", "Kısa konuş, isim ve kişisel bilgi verme.", "Anladıysan \"anlaşıldı\" de."),
            Needed("Ziyaretçi karşılama", 2, null, "Kime geldiğini sor, o kişiyi ara.", "Onay gelmeden içeri alma.", "Yalnız işletmenin istediği bilgiyi al.", "Çıkarken kartı geri iste."),
            Needed("Olay olunca", 2, null, "Önce kendini ve çevreni güvene al.", "112'yi ara, adresi açık söyle.", "Olay yerine dokunma, kimseyi yaklaştırma.", "Vardiya amirine haber ver, resmî deftere saatiyle yaz."),
        ],
        "Resmî nöbet ve silah devir defterlerin yerinde kalsın. Bu listeler onların yerine geçmez; ziyaretçi ya da olaya karışan kişinin adını buraya yazma.");

    public static readonly SectorPack Production = new(BusinessType.Production, "Üretim", SectorGroup.Operations, "08:00", "00:00",
        ["Operatör", "Kalite kontrol", "Bakım", "Vardiya amiri"],
        [
            Open("Vardiya başlangıcı", "Operatör",
                "Önceki vardiyanın notunu oku", "Koruyucu ekipmanını giy", "Makine koruyucularının takılı olduğunu gör", "Acil durdurma düğmesini dene", "Yağ, basınç ve göstergelere bak", "Hammadde ve iş emrini kontrol et"),
            During("Üretim kaydı", "Operatör", Num("Sağlam ürün", "adet"), Num("Hatalı ürün", "adet"), Num("Duruş süresi", "dk"), "Duruşun nedenini yaz"),
            During("Kalite turu", "Kalite kontrol", "İlk ürünü ölç ve onayla", "Saat başı örnek al", "Hatalıyı ayır ve etiketle", "Etiket ve paket bilgisini kontrol et"),
            Close("Vardiya sonu", null,
                "Makineyi güvenli kapat", "Makine dururken çalışma alanını ve makineyi temizle", "Artan malzemeyi yerine kaldır", "Arızaları bakıma yaz", "Sonraki vardiyaya iş durumunu bırak"),
            Weekly(Friday, "Haftalık makine bakımı", "Bakım", "Yağlama", "Kayış ve bağlantılar", "Filtreler", "Elektrik panosu çevresi", "Yedek parça eksiği"),
        ],
        [
            new("Yedek parça siparişini ver", TaskCategory.Supply, "Bakım"), new("Ölçü aletlerini kontrole gönder", TaskCategory.Technical, "Kalite kontrol"),
            new("Hurda alanını düzenle", TaskCategory.Cleaning), new("Yeni iş emrini ekibe anlat", TaskCategory.Training, "Vardiya amiri"),
        ],
        [
            GeneralPack.FirstDay,
            Needed("Makineyi güvenli kullanma", 1, "Operatör", "Eğitimini almadığın makineyi çalıştırma.", "Koruyucuyu sökme, bol giysi ve takıyla yaklaşma.", "Sıkışmayı makine dururken ve enerjisi kesikken gider.", "Acil durdurmanın yerini gözün kapalı bil."),
            Card("Koruyucu ekipman", 1, "Hangi alanda ne takılacağını öğren.", "Hasarlı ekipmanı değiştir.", "Kulak koruyucuyu ve gözlüğü iş bitene kadar çıkarma."),
            Needed("Vardiya devri", 5, null, "Makine başında yüz yüze devret.", "Yarım kalan işi ve arızayı söyle.", "Hatalı ürün varsa göster.", "Notu yazmadan ayrılma."),
        ]);

    public static readonly SectorPack Logistics = new(BusinessType.Logistics, "Depo ve lojistik", SectorGroup.Operations, "08:00", "20:00",
        ["Depo görevlisi", "Forklift operatörü", "Sevkiyat", "Şoför"],
        [
            Open("Depo açılışı", null,
                "Koridorları ve acil çıkışları gez, engel varsa kaldır", "Günün giriş ve çıkış listesini al", "El terminali ve yazıcıları dene", "Dünden kalan siparişleri öne al"),
            Open("Forklift günlük kontrolü", "Forklift operatörü",
                "Çatal, zincir ve direkte hasar var mı bak", "Yağ ya da hidrolik kaçağı var mı bak", "Lastiklere bak", "Fren, direksiyon ve kornayı dene", "Işık ve geri vites uyarısını dene", "Kemer çalışıyor mu bak", "Arıza varsa kullanma, sorumluya söyle"),
            During("Mal kabul", "Depo görevlisi", "İrsaliye ile koliyi karşılaştır", "Hasarlı koliyi ayır, sürücünün yanında yaz", "Etiketle ve rafına koy", Num("Gelen palet", "adet")),
            Close("Sevkiyat kapanışı", "Sevkiyat", "Çıkan siparişleri say", Num("Çıkan koli", "adet"), "Gitmeyen siparişi ve nedenini yaz", "Yarının yüklemesini sıraya koy"),
            Close("Depo kapanışı", null, "Forklifti çatalı yerde park et, elektrikliyse şarja tak", "Koridor ve rampayı temizle", "Kapı ve rampaları kapat", "Işık ve alarmı kontrol et, kapıyı kilitle"),
        ],
        [
            new("Raf sayımı yap", TaskCategory.Supply, "Depo görevlisi"), new("Hasarlı rafları işaretle", TaskCategory.Technical),
            new("Araç bakımını yaptır", TaskCategory.Technical, "Şoför"), new("Paket malzemesi siparişini ver", TaskCategory.Supply),
        ],
        [
            GeneralPack.FirstDay,
            Card("Yük kaldırma", 1, "Kaldırmadan önce ağırlığını dene.", "Dizlerini bük, belini düz tut.", "Yükü gövdene yakın taşı, dönerken ayağınla dön.", "Ağırsa yardım iste ya da araç kullan."),
            Card("Forklift çevresinde yürüme", 1, "Yaya yolundan ayrılma, köşede dur ve bak.", "Operatörle göz göze gelmeden geçme.", "Kalkık çatalın altından geçme.", "Çatala ya da kabine yolcu olarak binme."),
            Needed("Sipariş toplama", 2, "Depo görevlisi", "Listeyi raf sırasına göre oku.", "Ürün kodunu ve adedi iki kez kontrol et.", "Eksik çıkarsa yerine başkasını koyma, sor.", "Paketi kapatmadan listeyle karşılaştır."),
        ],
        "Forklifti yalnız belgesi olan kullansın. Günlük kontrol, periyodik kontrolün yerine geçmez.");
}
