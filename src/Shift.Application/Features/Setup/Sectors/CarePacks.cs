using Shift.Domain.Entities;
using static Shift.Application.Features.Setup.Sectors.Pack;

namespace Shift.Application.Features.Setup.Sectors;

// Sağlık ve bakım. Listeler yalnız mekân, cihaz ve malzeme içindir: hasta, ilaç uygulaması ya da
// tedavi maddesi KONMAZ (sağlık verisi toplanmaz, uygulama sağlık kaydının yerini tutmaz).
internal static class CarePacks
{
    public static readonly SectorPack Clinic = new(BusinessType.Clinic, "Klinik ve muayenehane", SectorGroup.Care, "08:30", "18:30",
        ["Karşılama", "Hemşire", "Asistan", "Temizlik"],
        [
            Open("Klinik açılışı", null,
                "Işık, havalandırma ve cihazları aç", "Bekleme salonunu ve tuvaletleri kontrol et", "Muayene odalarında eldiven, maske ve örtüyü tamamla", "Randevu listesini odalara göre ayır", "Geceden kalan mesajlara dön"),
            Open("Cihaz ve malzeme kontrolü", "Hemşire",
                "Sterilizasyon cihazını aç, kılavuzundaki günlük testi yap", "Steril paketlerin tarihine ve sağlamlığına bak", "Acil müdahale dolabının tam olduğunu gör", Num("İlaç ve aşı dolabı", "°C"), "Kesici alet kutusunun doluluğuna bak"),
            During("Oda temizliği", "Temizlik", "Muayene masası ve tezgâhları dezenfekte et", "Kapı kolu ve sandalyeleri sil", "Çöpü ve örtüyü değiştir", "Lavaboda sabun ve havluyu tamamla"),
            Close("Klinik kapanışı", null,
                "Kullanılan aletleri temizlemeye ve sterilizasyona ver", "Tıbbi atığı kırmızı torbasında, kapaklı kabına koy", "Ekranları kilitle, kâğıt dosyaları dolaba kaldır", Num("İlaç ve aşı dolabı", "°C"), "Açık kalması gerekmeyen cihazları kapat, ilaç dolabına dokunma", "Işık ve alarmı kontrol et, kapıyı kilitle"),
            Weekly(Friday, "Haftalık sarf malzemesi", "Asistan", "Eldiven, maske ve örtü", "Enjektör ve pansuman malzemesi", "Dezenfektan", "Son kullanma tarihleri", "Kâğıt ve toner"),
        ],
        [
            new("Yarının randevularını hatırlat", TaskCategory.Service, "Karşılama"), new("Sarf malzemesi siparişini ver", TaskCategory.Supply, "Asistan"),
            new("Cihaz bakımı için servis çağır", TaskCategory.Technical), new("Tıbbi atık teslimini takip et", TaskCategory.Cleaning),
        ],
        [
            GeneralPack.FirstDay,
            Card("Kişisel bilgileri koruma", 1, "Hasta bilgisini başkasının yanında sesli söyleme.", "Ekrandan kalkarken kilitle.", "Hasta bilgisini mesaj grubuna ya da Shiftle'ye yazma.", "Telefonda bilgi vermeden önce işletmenin kuralını sor."),
            Needed("El hijyeni", 1, null, "Her hastadan önce ve sonra ellerini temizle.", "Eldiven el yıkamanın yerine geçmez.", "Her hastada yeni eldiven tak, çıkarınca ellerini temizle.", "Tırnaklarını kısa tut, takı takma."),
            Needed("Atık ayırma", 3, null, "Kesici ve deliciyi yalnız kendi kutusuna at.", "Kutunun dörtte üçü dolunca ağzını kapat, yenisini koy.", "Tıbbi atığı evsel çöpe karıştırma.", "İğne batarsa yeri su ve sabunla yıka, hemen sorumluya söyle."),
            GeneralPack.Complaint,
        ],
        "Listelere ve notlara hasta adı ya da sağlık bilgisi yazma. Hasta kaydı kendi sisteminde kalsın.");

    public static readonly SectorPack CareHome = new(BusinessType.CareHome, "Bakım merkezi", SectorGroup.Care, "08:00", "08:00",
        ["Bakım personeli", "Hemşire", "Mutfak", "Temizlik", "Gece görevlisi"],
        [
            Open("Sabah devri", "Bakım personeli",
                "Gece ekibinin notlarını oku", "Çağrı zillerini birkaç odada dene", "Koridor ve odalarda ıslak zemin ya da engel var mı bak", "Tekerlekli sandalye frenlerini kontrol et", "Eldiven, bez ve örtüyü tamamla"),
            Close("Gece devri", "Bakım personeli",
                "Dış kapıları ve pencereleri kontrol et", "Gece ışıklarını aç", "Yatak korkuluklarını ve çağrı zillerini kontrol et", "Acil çıkışların açık olduğunu gör", "Sabah ekibine ad yazmadan not bırak"),
            Log(During("Mutfak kontrolü", "Mutfak", Num("Soğuk dolap", "°C"), Num("Derin dondurucu", "°C"), "Son kullanma tarihlerine bak", "Tezgâh ve zemini temizle", "Öğünü saatinde çıkar")),
            During("Ortak alan temizliği", "Temizlik", "Tutunma kolları ve kapı kollarını sil", "Banyo ve tuvaletleri temizle", "Zemini kuru bırak, uyarı levhası koy", "Çöpleri boşalt"),
            Weekly(Wednesday, "Haftalık güvenlik turu", null, "Yangın tüpleri", "Asansör", "Jeneratör ve acil ışıklar", "Bahçe ve rampalar", "Arızaları yaz"),
        ],
        [
            new("Çamaşırları ayır ve yerine koy", TaskCategory.Cleaning, "Temizlik"), new("Haftalık etkinliği hazırla", TaskCategory.Service, "Bakım personeli"),
            new("Tekerlekli sandalye bakımı", TaskCategory.Technical), new("Temizlik ve bez siparişini ver", TaskCategory.Supply),
        ],
        [
            GeneralPack.FirstDay, GeneralPack.Hygiene,
            Card("Mahremiyet ve saygı", 1, "Odaya kapıyı çalarak gir.", "Ne yapacağını önce söyle, sonra başla.", "Sakinlerin fotoğrafını çekme, bilgisini paylaşma.", "Yakını bilgi isterse yetkiliye yönlendir."),
            Needed("Düşme olunca", 2, null, "Hemen kaldırma, yanında kal.", "Hemşireyi çağır.", "Gerekirse 112'yi ara.", "Olayı merkezin kendi kayıt formuna yaz."),
        ],
        "Listelere ve notlara sakinlerin adını ya da sağlık bilgisini yazma. Bakım kaydı kendi sisteminde kalsın.");
}
