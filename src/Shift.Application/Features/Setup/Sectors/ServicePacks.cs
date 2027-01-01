using Shift.Domain.Entities;
using static Shift.Application.Features.Setup.Sectors.Pack;

namespace Shift.Application.Features.Setup.Sectors;

internal static class ServicePacks
{
    public static readonly SectorPack Hotel = new(BusinessType.Hospitality, "Otel ve konaklama", SectorGroup.Service, "08:00", "08:00",
        ["Resepsiyon", "Kat görevlisi", "Kahvaltı ve servis", "Teknik", "Gece görevlisi"],
        [
            Open("Resepsiyon sabah devri", "Resepsiyon",
                Num("Devralınan kasa", "TL"), "Gece notlarını oku", "Bugün gelen ve ayrılan odaları çıkar", "Oda durumunu kat ekibiyle karşılaştır", "Özel istekleri ilgili kişiye ilet"),
            Close("Resepsiyon gece devri", "Resepsiyon",
                Num("Devredilen kasa", "TL"), "Gelmeyen rezervasyonların sayısını nota yaz", "Sabah uyandırma ve transferleri oda numarasıyla listele", "Dış kapıları ve ortak alanları gez", "Sabah ekibine not bırak"),
            During("Kat işleri", "Kat görevlisi",
                "Çıkış yapan odalardan başla", "Çarşaf ve havluları değiştir", "Banyoyu temizle, sabun ve şampuanı tamamla", "Işık, klima, televizyon ve prizleri dene", "Unutulan eşyayı oda numarasıyla kayda al", "Biten odayı resepsiyona bildir", "Arızayı teknik ekibe yaz"),
            Log(Open("Kahvaltı hazırlığı", "Kahvaltı ve servis", "Büfeyi kur, etiketleri koy", Num("Soğuk büfe", "°C"), Num("Sıcak büfe", "°C"), "Çay, kahve ve suyu hazırla", "Masaları kur")),
            During("Teknik tur", "Teknik", "Sıcak su ve kazanı kontrol et", "Asansörü dene", "Acil çıkışların açık olduğunu gör", "Odalardan gelen arızaları kapat"),
        ],
        [
            new("Kat arabalarını tamamla", TaskCategory.Supply, "Kat görevlisi"), new("Halı ve perde temizliği", TaskCategory.Cleaning, "Kat görevlisi"),
            new("Klima filtrelerini temizle", TaskCategory.Technical, "Teknik"), new("Çamaşırhane sayımı yap", TaskCategory.Supply, "Kat görevlisi"),
        ],
        [
            GeneralPack.FirstDay,
            Needed("Oda temizliği sırası", 2, "Kat görevlisi", "Kapıyı çal, bekle, tekrar çal.", "Yukarıdan aşağı, içeriden kapıya doğru çalış.", "Banyo bezini odada kullanma.", "Çıkmadan kapıdan odaya bir kez bak."),
            Needed("Giriş işlemi", 3, "Resepsiyon", "Misafiri selamla, rezervasyonu bul.", "Kimlik kaydını işletmenin sistemine yap, telefonla fotoğrafını çekme.", "Oda, kahvaltı ve çıkış saatini söyle.", "Anahtarı verirken oda numarasını yüksek sesle söyleme."),
            GeneralPack.Complaint,
        ],
        "Listelere ve notlara misafir adı yerine oda numarası yaz.");

    public static readonly SectorPack Beauty = new(BusinessType.Beauty, "Kuaför ve güzellik", SectorGroup.Service, "09:00", "20:00",
        ["Kuaför", "Güzellik uzmanı", "Karşılama", "Asistan"],
        [
            Open("Salon açılışı", null,
                "Işık, su ısıtıcı ve müziği aç", "Randevulara bak, koltukları ayır", "Koltuk, ayna ve lavaboları sil", "Temiz havlu ve tek kullanımlık önlükleri koy", "Aletlerin temiz ve kutusunda olduğunu gör"),
            During("Müşteri arası temizlik", null,
                "Koltuğu ve tezgâhı sil", "Tarak, makas ve aletleri dezenfekte et", "Havlu ve önlüğü değiştir", "Yerdeki saçı topla", "Ellerini yıka"),
            Close("Salon kapanışı", null,
                "Aletleri yıka, dezenfekte et ve kurula", "Havluları yıkamaya at", "Boya kapları ve lavaboları temizle", "Maşa, fön ve ısıtıcıların fişini çek", "Yarının randevularını kontrol et", Num("Kasa kapanış tutarı", "TL"), "Işık ve alarmı kontrol et, kapıyı kilitle"),
            Weekly(Monday, "Haftalık malzeme kontrolü", null, "Boya ve oksidan", "Eldiven, önlük ve bant", "Dezenfektan", "Son kullanma tarihleri"),
        ],
        [
            new("Boya siparişini ver", TaskCategory.Supply), new("Ağda makinesi ve cihazların bakımını yaptır", TaskCategory.Technical, "Güzellik uzmanı"),
            new("Raf ürünlerini say", TaskCategory.Supply, "Karşılama"), new("Fön ve makine filtrelerini temizle", TaskCategory.Cleaning, "Asistan"),
        ],
        [
            GeneralPack.FirstDay,
            Needed("Alet temizliği", 1, null, "Önce saçı ve kiri temizle.", "Dezenfektanı ürünün üstünde yazan oranda hazırla.", "Yazan süre kadar beklet, sonra durula ve kurula.", "Tek kullanımlık ürünü ikinci kez kullanma."),
            Card("Randevu alma", 2, "İşlemi, günü ve saati sor.", "Süreyi doğru yaz, arkasına randevu sıkıştırma.", "Boya için deneme gerekip gerekmediğini uzmana sor.", "Randevuyu geri oku."),
            GeneralPack.Complaint,
        ],
        "Listelere ve notlara müşterinin adını, telefonunu ya da cilt ve alerji bilgisini yazma. Randevu kaydı kendi yerinde kalsın.");

    public static readonly SectorPack Gym = new(BusinessType.Gym, "Spor salonu", SectorGroup.Service, "07:00", "23:00",
        ["Antrenör", "Karşılama", "Temizlik"],
        [
            Open("Salon açılışı", null,
                "Zeminde ıslaklık ya da hasar var mı bak", "Koşu bandı ve bisikletleri aç, çalıştığını gör", "Ağırlıkları yerine koy, gevşek kilit var mı bak", "Kablolu aletlerde kablo ve pimleri kontrol et",
                "Sprey, havlu ve suyu tamamla", "Acil çıkışların açık olduğunu gör"),
            During("Soyunma odası turu", "Temizlik", "Zemini kurula", "Duş ve tuvaletleri temizle", "Sabun ve kâğıdı tamamla", "Unutulan eşyayı saatiyle kayda al", "Çöpleri boşalt"),
            Close("Salon kapanışı", null,
                "Salonu ve soyunma odalarını gez, içeride kimse kalmasın", "Aletleri sil, ağırlıkları yerine koy", "Koşu bantlarını, ekranları ve müziği kapat", "Kirli havluları topla", Num("Kasa kapanış tutarı", "TL"), "Işık ve alarmı kontrol et, kapıyı kilitle"),
            Weekly(Wednesday, "Haftalık alet kontrolü", "Antrenör", "Cıvata ve kaynakları kontrol et", "Koşu bandı kayışlarına bak", "Döşeme yırtığı var mı bak", "Bozuk aleti kapat, üstüne yazı as", "Servis gerekeni yaz"),
        ],
        [
            new("Bozuk alet için servis ara", TaskCategory.Technical), new("Üyeliği bitecek olanlara haber ver", TaskCategory.Service, "Karşılama"),
            new("Grup dersi programını as", TaskCategory.Service, "Antrenör"), new("Havlu ve temizlik siparişini ver", TaskCategory.Supply),
        ],
        [
            GeneralPack.FirstDay,
            Card("Yeni üyeyi gezdirme", 2, "Salonu, soyunma odasını ve çıkışları göster.", "Aletten sonra silme kuralını söyle.", "Hedefini sor, antrenörle tanıştır.", "Sağlık sorununu listeye ya da nota yazma, antrenöre yönlendir."),
            Needed("Salonda kaza olunca", 3, null, "Kişiyi kaldırmaya çalışma.", "112'yi ara, adresi açık söyle.", "Çevreyi boşalt, yanından ayrılma.", "Vardiya sorumlusuna haber ver."),
            GeneralPack.Complaint,
        ],
        "Listelere ve notlara üyelerin adını ya da sağlık bilgisini yazma.");
}
