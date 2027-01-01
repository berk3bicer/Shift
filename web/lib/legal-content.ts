// Shiftle'nin yasal metinlerinin TEK kaynağı. Bu dosya marketing/lib ve web/lib içinde BİRE BİR aynı durur
// (web testi "kvkk: metin dosyası iki yerde aynı" denetler): site metni sayfa olarak, panel kayıt, davet ve
// bildirim ekranında "sonuna kadar oku" penceresi olarak aynı veriyi çizer. Metin değişince LEGAL_VERSION artar;
// KvkkText.cs ve web/lib/kvkk.ts ile birlikte.
//
// Dayanak (resmî kaynaklar, 29.12.2026 araştırması): 6698 sayılı Kanun m.3, 5, 6, 9, 10, 11, 12, 13, 14;
// Aydınlatma Tebliği (RG 10.3.2018/30356); Başvuru Tebliği (aynı gün); Kurul'un 2026/347 sayılı ilke kararı
// (aydınlatma onaya bağlanmaz, açık rıza ayrı metin ve ayrı beyanla alınır, metin sade olur);
// Silme/Yok Etme/Anonim Hale Getirme Yönetmeliği; Kurul'un 2019/10 sayılı ihlal kararı.
// 2.1.2027: stok ve sipariş kayıtları eklendi; Kanun m.3, 5, 9, 10 ve Aydınlatma Tebliği m.5, 6 yeniden okundu.
// Yazı biçimi: **kalın**, [bağlantı](/yol), {{alan}} (LEGAL). Köşeli parantezli boşluk "taslak" sayılır.

// Veri sorumlusu gerçek kişi olabilir (KVKK m.3/1-ı): şirket kurulana kadar burada kişinin adı durur.
export const LEGAL = {
  name: "Berke Biçer", // ad soyad; şirket kurulunca unvan
  place: "Maltepe, İstanbul", // ilçe ve il
  email: "merhaba@shiftle.com.tr", // posta kutusu Turhost'ta
  phone: "0538 447 20 12",
  host: "sunucu.com.tr", // sunucu firması; metin sunucunun ve e-posta firmasının Türkiye'de olduğunu söyler
};

export const LEGAL_READY = Object.values(LEGAL).every(Boolean);

export const LEGAL_VERSION = "2027-01-02";

export type Block = { p: string } | { h: string } | { ul: string[] } | { ol: string[] } | { note: string };
export type LegalSectionData = { id: string; title: string; blocks: Block[] };
export type LegalDoc = { slug: string; title: string; lead: string; sections: LegalSectionData[] };

// ─────────────────────────────────────────────────────────────────────────────────────────────
// 1) KVKK AYDINLATMA METNİ (m.10). Onay istenmez; kutu yalnız "okudum ve anladım" der.
// ─────────────────────────────────────────────────────────────────────────────────────────────
export const KVKK_DOC: LegalDoc = {
  slug: "kvkk",
  title: "KVKK Aydınlatma Metni",
  lead: "Hangi kişisel verini, neden, hangi hukuki sebeple ve ne kadar süre tuttuğumuzu; kimlerle paylaştığımızı ve haklarını nasıl kullanacağını anlatır. Bilgilendirme metnidir, senden onay istemez.",
  sections: [
    {
      id: "kapsam",
      title: "Bu metin kimin için?",
      blocks: [
        { p: "Shiftle ile üç yerde karşılaşabilirsin: işletmeni kaydedersin, işletmenin davetiyle ekibine katılırsın ya da sitemizden fiyat istersin. Verinin kimde olduğu bu üç durumda ve her işlemde aynı değildir; bu yüzden iki ayrı bölümde anlatıyoruz:" },
        { ul: [
          "**Bizim sorumlu olduğumuz veriler:** hesabın, aboneliğin, güvenliğin ve bize yazdıkların. Bunları kendi amaçlarımız için biz işleriz.",
          "**İşletmen adına işlediğimiz veriler:** vardiya, giriş çıkış, izin gibi iş kayıtların. Bunlarda veri sorumlusu çalıştığın işletmedir; biz yalnızca onun adına ve talimatıyla saklarız.",
        ] },
        { p: "**Bir işletmenin tedarikçisiysen:** seninle sipariş için iletişim kuran işletme, firmanın adını ve iletişim bilgisini Shiftle'ye yazmış olabilir. Bu kayıtta da veri sorumlusu o işletmedir; ayrıntısı aşağıda." },
        { note: "Shiftle sürümüne göre bazı bölümler kapalı olabilir (ücret, bordro, avans, bahşiş, belge, fotoğraf ve hastalık izni gibi). Kapalı bir bölüme yeni veri girilmez; daha önce girilmiş bir kayıt silinmez, işletmenin kaydı olarak durur." },
      ],
    },
    {
      id: "sorumlu",
      title: "Verinden kim sorumlu?",
      blocks: [
        { p: "**Bizim sorumlu olduğumuz veriler için:** Shiftle'yi geliştiren ve işleten {{name}} ({{place}}). Ulaşmak için: {{email}}, {{phone}}." },
        { p: "**İş kayıtların için:** çalıştığın işletme. Verilerinin neden tutulduğunu ve hukuki sebebini sana işletmen kendi aydınlatma metniyle anlatır. Biz o kayıtlarda veri işleyeniz." },
      ],
    },
    {
      id: "bizim-veriler",
      title: "Bizim sorumlu olduğumuz veriler: ne, neden, hangi sebeple?",
      blocks: [
        { h: "Hesap bilgileri" },
        { p: "Ad soyad, e-posta, işletme adı ve türü, yazdıysan telefon numaran. Şifrenin kendisini değil, geri çevrilemeyen özetini saklarız. İşletmen seni karekodla davet ederse kodun da yalnızca özeti tutulur; kod 15 dakika geçerlidir ve bir kez kullanılır." },
        { ul: [
          "**Amaç:** hesabını açmak ve hizmeti sunmak; davet, e-posta doğrulama ve şifre yenileme e-postalarını göndermek; kurulumda yardım etmek.",
          "**Hukuki sebep:** işletmeyi kaydeden kişi için sözleşmenin kurulması ve ifası (KVKK m.5/2-c). İşletmenin davetiyle katılan çalışan için meşru menfaat (m.5/2-f): işletmen seni davet ettiği için hesabının açılması ve giriş yapabilmen. Bu amaç için yalnızca adın ve e-postan gerekir; reklam için kullanmayız.",
        ] },
        { h: "Deneme ve abonelik bilgileri" },
        { p: "Deneme ve kullanım süresinin bitişi, süre uzatmaları, seninle yaptığımız görüşmelerin notları. Deneme kartıyla kaydolduysan kart kodun ve kartı kime verdiğimize dair notumuz. Kodu işletme sahibi yazar; süre kayıtlarını ve notları biz tutarız." },
        { ul: [
          "**Amaç:** kullanım süresini takip etmek ve bitmeden haber vermek.",
          "**Hukuki sebep:** sözleşmenin ifası (m.5/2-c).",
        ] },
        { h: "Güvenlik ve onay kayıtları" },
        { p: "Bu metni okuduğunu ya da koşulları kabul ettiğini belirttiğin tarih, metnin sürümü ve o andaki IP adresin (IPv6'da yalnızca ağ bloğu); telefon bildirimi için verdiğin ve geri çektiğin iznin tarihi, sürümü ve IP adresin. Ayrıca giriş denemelerini sınırlamak için IP adresin kısa süre geçici olarak sayılır, kalıcı yazılmaz. Oturumun, şifre özetin gibi giriş bilgilerin de hesabınla birlikte tutulur." },
        { ul: [
          "**Amaç:** hesabını yetkisiz girişe ve denemelere karşı korumak; seni bilgilendirdiğimizi ve rızanı doğru aldığımızı gösterebilmek.",
          "**Hukuki sebep:** meşru menfaat (m.5/2-f); gösterebilmek için de bir hakkın tesisi, kullanılması ya da korunması (m.5/2-e).",
        ] },
        { h: "Bize yazdıkların ve fiyat istekleri" },
        { p: "Panelden gönderdiğin öneri ve sorunlar, e-postayla ilettiklerin. Sitedeki formdan fiyat istediysen adın, e-postan, yazdıysan telefonun, işletmenin adı ve alanı, kişi ve şube sayın, seçtiklerin ve notun. Notuna çalışanlarının adını ya da kişisel bilgisini yazma; gerekmiyor." },
        { ul: [
          "**Amaç:** sana cevap vermek, sorunu çözmek, istediğin fiyatı söylemek.",
          "**Hukuki sebep:** fiyat isteğinde, senin talebinle sözleşme öncesi adım atmak (m.5/2-c); öneri ve sorunlarda meşru menfaat (m.5/2-f).",
        ] },
        { h: "E-postalar" },
        { p: "Gönderdiğimiz e-postalar hizmetin işleyişi içindir: davet, doğrulama, şifre yenileme, süre hatırlatması. Reklam ya da kampanya e-postası göndermiyoruz; göndermek istersek önce ayrıca izin isteriz." },
        { h: "Telefon bildirimi (isteğe bağlı)" },
        { p: "Bu yalnızca sen açarsan çalışır ve ayrı bir açık rıza metniyle istenir: [Telefon bildirimi açık rıza metni](/bildirim-rizasi). Açmadığında bildirimleri uygulamanın içinde görürsün." },
      ],
    },
    {
      id: "isletme-adina",
      title: "İşletmen adına işlediğimiz veriler",
      blocks: [
        { p: "İşletmen Shiftle'yi kullandıkça ekibiyle ilgili kayıtlar tutar. Bunlarda veri sorumlusu işletmendir; **hangi veriyi, neden ve ne kadar süre tuttuğuna o karar verir.** Biz yalnızca hizmeti sunmak için, onun talimatıyla (panelde yaptığı ayarlar ve girdiği kayıtlar) saklarız ve kendi amacımız için kullanmayız. Bu kayıtları ancak işletmen destek için yazılı olarak isterse, bir arıza ya da güvenlik sorunu gerektirirse veya kanun zorunlu kılarsa açarız." },
        { p: "İşletmen hangi bölümleri kullanıyorsa seninle ilgili şunlar bulunabilir:" },
        { ul: [
          "ad soyad, e-posta, pozisyon, şube, işe giriş tarihi, haftalık izin günü,",
          "vardiya planı, giriş ve çıkış saatlerin, molaların, yöneticinin bunlarda yaptığı düzeltme ve onaylar (kim, ne zaman, neden),",
          "internet yokken bastığın giriş ve çıkışın saati ve bunun internetsiz yapıldığı bilgisi,",
          "izin ve müsaitlik talepleri, vardiyanı bırakma ve takas isteklerin, bunlara yazdığın açıklamalar,",
          "görevler, kontrol listeleri, vardiya notları, gün kapanışı özetleri,",
          "sana giden duyuruyu okuyup okumadığın ve ne zaman okuduğun,",
          "stok ve sipariş kayıtları: sayımı, mal kabulünü ve fireyi kimin ne zaman yazdığı, siparişi kimin hazırladığı, bunlara yazılan notlar,",
          "eğitim ve beceri kayıtları, vardiya sonu cevapların, teşekkürler,",
          "açılırsa: saat ücreti, avans ve ek ödeme, bahşiş payı, belgeler ve fotoğraflar.",
        ] },
        { p: "İzin talebine hastalığının ne olduğunu yazma. Sağlıkla ilgili bilgi özel nitelikli kişisel veridir ve bu bilgiye ihtiyacımız yok. Shiftle konumunu takip etmez, parmak izi ya da yüz verisi almaz." },
        { p: "Listelere ve notlara müşteri, misafir, hasta, bakılan kişi ya da ziyaretçi gibi kişilerin adını, telefonunu ya da sağlık bilgisini de yazma. Shiftle bu kişilerin kaydını tutmak için değildir; o kayıtlar işletmenin kendi sisteminde kalır. Yine de yazılırsa bu bilgiden işletmen sorumludur, biz onun adına saklarız." },
        { p: "**Tedarikçi bilgileri:** İşletmen sipariş verdiği firmanın adını, sipariş telefonunu ve e-postasını, teslimat günlerini ve bir not yazabilir. Bir şirketin genel bilgisi kişisel veri değildir; firma bir kişinin adını taşıyorsa ya da yazılan telefon ve e-posta belirli bir kişininse kişisel veridir. Bu bilgi yalnızca işletmenin siparişini hazırlaması için tutulur; tedarikçiyi aydınlatmak da işletmenin görevidir." },
        { p: "**Sipariş nasıl gider?** Shiftle tedarikçiye kendiliğinden sipariş ya da mesaj göndermez, yalnızca metni hazırlar. İşletmedeki kişi WhatsApp ya da e-posta düğmesine basarsa kendi uygulaması açılır; tedarikçinin numarası ya da e-postası ve sipariş metni o uygulamaya geçer. Gönderen o kişidir ve o uygulamanın kendi koşulları geçerlidir. WhatsApp yurt dışındaki bir hizmettir; kullanmak istemeyen metni kopyalayıp başka yolla iletebilir." },
        { p: "**Kim görür?** Sen kendi kayıtlarını, yetkililer rolüne göre kendi ekibinin kayıtlarını görür. Duyuruyu kimin okuduğunu duyuru yetkisi olanlar, saatlerindeki düzeltmelerin geçmişini puantaj yetkisi olanlar ve sen görürsün. Stok, sipariş ve tedarikçi kayıtlarını yalnızca o şubede stok yetkisi olanlar görür." },
        { p: "**Ekip arkadaşların** aynı şubenin yayınlanmış çizelgesinde adını, pozisyonunu ve vardiya saatlerini görür; şubenin vardiya defterine yazdığın notu da okuyabilir (yalnız yöneticilere yazdıkların hariç). Takas istersen yazdığın açıklamayı takas istediğin kişi de görür. Ekip çizelgesinde giriş çıkış saatlerin, iznin ve ücretin görünmez. Başka işletmeler hiçbir şey göremez." },
        { p: "Bu kayıtlar için **işletmenin kendi aydınlatma metni** vardır; bize başvurursan isteğini işletmene iletiriz." },
      ],
    },
    {
      id: "toplama",
      title: "Nasıl topluyoruz?",
      blocks: [
        { p: "Çoğunlukla otomatik yolla, elektronik ortamda: senin ya da işletmenin panele yazdıklarından ve uygulamayı kullanırken oluşan kayıtlardan (giriş çıkış saati, oturum, IP adresi). Görüşme ve kart notlarını biz elle yazarız; bunlar da aynı sistemde durur (kısmen otomatik yol). Tedarikçi bilgisini işletmenin yetkilisi yazar. Adını işletmen girmiştir; e-postanı da işletmen girmiştir ya da hesabını açarken kendin yazmışsındır." },
      ],
    },
    {
      id: "paylasim",
      title: "Kimlerle paylaşıyoruz, ne amaçla?",
      blocks: [
        { ul: [
          "**İşletmendeki yetkililer:** iş kayıtlarını, işletmenin verdiği role göre görür.",
          "**Ekip arkadaşların:** işi birlikte yürütebilmeniz için adını, pozisyonunu ve yayınlanmış vardiyalarını görür.",
          "**Sunucu firması:** {{host}}, verilerin Türkiye'de saklanması için.",
          "**E-posta firmaları:** davet, doğrulama, şifre ve hatırlatma e-postalarının Türkiye'den iletilmesi için SenderTR; posta kutumuz için Turhost.",
          "**Yetkili kurumlar:** kanunen bilgi vermemiz gerekiyorsa, yalnızca istenen kadarı.",
          "**Telefon bildirim servisleri:** yalnızca telefon bildirimini sen açarsan; yurt dışındadır. Ayrıntısı ayrı açık rıza metnindedir.",
        ] },
        { p: "Verini satmayız ve reklam amacıyla kimseyle paylaşmayız. Telefon bildirimi dışında verini yurt dışına aktarmıyoruz. İşletmedeki kişinin sipariş metnini kendi WhatsApp'ından ya da e-postasından göndermesi bizim aktarımımız değildir." },
      ],
    },
    {
      id: "sure",
      title: "Ne kadar saklıyoruz?",
      blocks: [
        { p: "Kısaca: hesabın açık olduğu sürece. Kapatılmasını istediğinde hesabına bağlı verileri en geç 30 gün içinde sileriz; veritabanı yedekleri en çok 14 gün sonra kendiliğinden düşer. Fiyat isteğinde yazdıklarını en geç 6 ay içinde sileriz. E-posta yazışmalarını konu kapandıktan sonra en çok 1 yıl tutarız. İş kayıtlarının ne kadar tutulacağına işletmen karar verir." },
        { p: "Her veri türünün süresi, silme yöntemi ve kayıtlarımız: [Saklama ve İmha Politikası](/saklama-ve-imha)." },
      ],
    },
    {
      id: "cihaz",
      title: "Çerezler ve cihazında tuttuklarımız",
      blocks: [
        { p: "Yalnızca uygulamanın çalışması için gerekenleri kullanırız:" },
        { ul: [
          "oturumunu açık tutan çerez (en çok 30 gün),",
          "seçtiğin şubeyi, menünün açık ya da kapalı durumunu ve kapattığın hatırlatmaları tutan çerezler (birkaç günden bir yıla kadar),",
          "şube ekranı kullanılıyorsa o cihazın ekran oturumunu tutan çerez (en çok 400 gün),",
          "ses ve bildirim tercihini, ekranın son durumunu, çevrimdışı çalışma için uygulama dosyalarını cihazında tutan kayıtlar,",
          "yarım kalan stok sayımında yazdığın miktarlar; sayım kaydedilince ya da baştan başlayınca silinir, yoksa o cihazda kalır,",
          "internet yokken bastığın giriş ve çıkışın saati, şubesi ve okuttuğun kod; bağlantı gelince gönderilir ve cihazından silinir. Hesaptan çıksan da sen yeniden girene kadar o cihazda bekler, uygulamada başkasına gösterilmez.",
        ] },
        { p: "Reklam, ziyaretçi takibi ya da istatistik amaçlı çerez kullanmıyoruz. Bu yüzden çerez onayı sormuyoruz; ileride eklersek önce ayrıca izin isteriz." },
      ],
    },
    {
      id: "guvenlik",
      title: "Verini nasıl koruyoruz?",
      blocks: [
        { ul: [
          "Şifreli bağlantı; şifrelerin geri çevrilemez özetlenerek saklanması.",
          "Rol bazlı yetki: herkes yalnızca rolünün gerektirdiğini görür; her işletme yalnızca kendi verisini görür.",
          "Belge dosyaları şifreli saklanır. Veritabanının günlük yedeği alınır.",
        ] },
        { p: "Verilerine hukuka aykırı biçimde erişildiğini öğrenirsek işletmene gecikmeden, Kurul'a ve etkilenenlere mevzuattaki sürelerde haber veririz." },
      ],
    },
    {
      id: "haklar",
      title: "Hakların ve başvuru",
      blocks: [
        { p: "Kanun'un 11. maddesine göre bize başvurarak şunları isteyebilirsin:" },
        { ul: [
          "verinin işlenip işlenmediğini öğrenmek, işlendiyse bilgi almak,",
          "neden işlendiğini ve bu amaca uygun kullanılıp kullanılmadığını öğrenmek,",
          "yurt içinde ya da yurt dışında kimlere aktarıldığını bilmek,",
          "eksik ya da yanlışsa düzeltilmesini, şartları oluştuysa silinmesini veya yok edilmesini, bunların aktarılan kişilere bildirilmesini istemek,",
          "yalnızca otomatik sistemle yapılan bir analiz aleyhine sonuç doğurursa itiraz etmek,",
          "kanuna aykırı işleme yüzünden zarar gördüysen zararının giderilmesini istemek.",
        ] },
        { p: "**Nasıl başvurursun?** Türkçe olarak, bize kayıtlı e-postandan {{email}} adresine yazarak; yazılı olarak; ya da kayıtlı elektronik posta (KEP), güvenli elektronik imza veya mobil imza ile. Yazılı başvuru adresini aynı e-postadan ya da telefondan sorabilirsin." },
        { p: "**Başvurunda ne bulunmalı?** Başvuru Tebliği şunları zorunlu tutuyor: adın soyadın (yazılıysa imzan), T.C. kimlik numaran (yabancıysan uyruğun ve pasaport ya da varsa kimlik numaran), tebligata esas yerleşim yeri ya da iş yeri adresin, varsa bildirim için e-postan ve telefonun, talebinin konusu. Varsa ilgili belgeleri eklersin. Kimlik fotokopisi gönderme." },
        { p: "**Ne kadar sürede cevap alırsın?** İsteğin niteliğine göre en kısa sürede ve en geç 30 gün içinde, ücretsiz. Yalnızca cevap yazılı istenir ve 10 sayfayı geçerse, geçen her sayfa için Tebliğ'deki 1 TL'lik ücret; cevap bir kayıt ortamında verilirse o ortamın maliyeti istenebilir. Talebini kabul eder ya da gerekçesini yazarak reddederiz." },
        { p: "**İş kayıtların için** önce işletmene başvur; bize yazarsan isteğini işletmene iletiriz." },
        { p: "Başvurun reddedilirse, cevabı yetersiz bulursan ya da süresinde cevap alamazsan; cevabı öğrendiğin günden itibaren 30 gün içinde ve her hâlde başvurundan itibaren 60 gün içinde Kişisel Verileri Koruma Kurulu'na şikâyette bulunabilirsin. Şikâyetten önce bize başvurmuş olman gerekir." },
      ],
    },
    {
      id: "degisiklik",
      title: "Bu metin değişirse",
      blocks: [
        { p: "Verini yeni bir amaçla işlemeye başlamadan önce seni yeniden bilgilendiririz. Bu metnin sürümü sayfanın başındaki yürürlük tarihidir; eski sürümleri istersen e-postayla göndeririz." },
      ],
    },
  ],
};

// ─────────────────────────────────────────────────────────────────────────────────────────────
// 2) KULLANIM KOŞULLARI VE VERİ İŞLEME EKİ. İşletme sahibi kayıtta KABUL eder (sözleşme).
// ─────────────────────────────────────────────────────────────────────────────────────────────
export const TERMS_DOC: LegalDoc = {
  slug: "kosullar",
  title: "Kullanım Koşulları ve Veri İşleme Eki",
  lead: "Shiftle'yi işletmende kullanırken karşılıklı sorumluluklarımız ve ekibinin verilerinin nasıl işleneceği. İşletme sahibi kaydolurken kabul eder.",
  sections: [
    {
      id: "taraflar",
      title: "Kimler arasında?",
      blocks: [
        { p: "Bu koşullar, kaydı yapan işletme ile Shiftle'yi işleten {{name}} ({{place}}, {{email}}) arasındadır. Kaydı yapan kişi, işletme adına bu koşulları kabul etmeye yetkili olduğunu beyan eder." },
      ],
    },
    {
      id: "deneme",
      title: "Ücretsiz deneme",
      blocks: [
        { ul: [
          "30 gün ücretsizdir, kart bilgisi istenmez.",
          "Süre bitince kendiliğinden ücret doğmaz. Hesap silinmez; kayıtlarını görmeye devam edersin, yeni kayıt ekleyemezsin.",
          "Ücretli kullanım ancak ikimiz ayrıca anlaşırsak başlar.",
          "Deneme sırasında gerçek çalışan verisi girmeden önce bu koşulları ve KVKK aydınlatma metnini okumuş olmalısın.",
        ] },
      ],
    },
    {
      id: "kapsam",
      title: "Hizmetin kapsamı",
      blocks: [
        { p: "Shiftle vardiya, görev, giriş çıkış, puantaj, stok ve sipariş takibi gibi işleri yönetmen için bir araçtır. Planlanan ve kaydedilen saatleri karşılaştırır, inceleme gerektiren günleri işaretler." },
        { p: "Stok bölümü kayıt ve hesap içindir. Shiftle tedarikçiye kendiliğinden sipariş vermez, mesaj göndermez ve ödeme yapmaz; sipariş metnini hazırlar, sen gönderirsin. \"Gönderdim\" işareti yalnızca senin kaydındır, siparişin firmaya ulaştığını ya da kabul edildiğini göstermez." },
        { p: "Sürüme göre bazı bölümler (ücret ve bordro hesabı, avans, bahşiş, belge ve fotoğraf yükleme, hastalık izni) kapalı olabilir. Kapalı bölüme yeni veri girilmez; daha önce girilmiş kayıt silinmez, işletmenin kaydı olarak durur." },
      ],
    },
    {
      id: "sorumluluk",
      title: "İşletmenin sorumluluğu",
      blocks: [
        { ul: [
          "Ekibe doğru kişileri doğru rolle eklemek, ayrılanın hesabını kapatmak, şifreleri korumak.",
          "Girilen saat, izin ve (açıksa) ücret bilgilerinin doğru olması.",
          "Çalışma sürelerinin ve ödemelerin kanuna uygunluğunu kendisi sağlamak. Shiftle'nin uyarı ve hesapları yardımcı bilgidir; resmî bordronun, mali müşavirin ya da hukuki danışmanın yerine geçmez. Giriş çıkış kaydı bir kişinin işyerinde fiilen bulunduğunun tek başına kesin kanıtı değildir.",
          "Fazla çalışma onayı gibi yazılı belgeleri ve çalışana imzalatılması gereken nüshaları kanunun gerektirdiği şekilde ayrıca düzenlemek ve saklamak. Uygulamadaki \"onayla\" düğmesi güvenli elektronik imza ya da bu belgelerin yerine geçmez.",
          "Stok miktarlarını doğru girmek ve önerilen sipariş miktarını göndermeden önce kontrol etmek. Stok, satışla kendiliğinden düşmez; yalnızca yazılan sayım, mal kabulü ve fireyle değişir. Azalan ürün uyarısı ve öneri, girilen miktara dayanan yardımcı bilgidir.",
          "Siparişi firmaya kendisi vermek; fiyat, teslimat, iade ve ödemeyi firmayla kendisi kararlaştırmak. Shiftle bu alışverişin tarafı değildir.",
          "Alanına göre hazır gelen listeleri, görevleri ve eğitim kartlarını kendi işine göre düzenlemek. Bunlar örnektir; resmî formun, kanuni kontrolün ya da zorunlu eğitimin yerine geçmez.",
        ] },
      ],
    },
    {
      id: "veri-isleme",
      title: "Veri işleme eki: ekibinin ve tedarikçilerinin verileri",
      blocks: [
        { p: "Ekibinin iş kayıtlarında ve tedarikçi bilgilerinde KVKK'ya göre **veri sorumlusu işletmen, veri işleyen biziz.** Bu bölüm Kanun'un 12. maddesi (veri güvenliği) için yazılı talimat ve sözleşme yerini tutar." },
        { h: "İşlemenin konusu" },
        { ul: [
          "**Amaç:** işletmenin vardiya, görev, giriş çıkış, puantaj, stok ve sipariş işlerini yürütmesi için Shiftle hizmetini sunmak. Başka amaçla kullanmayız.",
          "**Veri kategorileri:** ekip üyelerinin kimlik ve iletişim bilgisi (ad soyad, e-posta), pozisyon ve şube, işe giriş tarihi, vardiya, giriş çıkış ve mola saatleri, bunlarda yapılan düzeltme ve onayların kaydı (kim, ne zaman, neden), izin ve müsaitlik, vardiya bırakma ve takas istekleri, görev, kontrol listesi, not ve gün kapanışı kayıtları, duyuruların okunma kaydı, stok sayımı, mal kabulü, fire ve siparişi kimin ne zaman yazdığı ve bunlara yazılan notlar, eğitim kayıtları, vardiya sonu cevapları ve teşekkürler; açıksa ücret, avans, bahşiş, belge ve fotoğraf. Tedarikçide firma adı, sipariş telefonu ve e-postası, teslimat günleri ve not.",
          "**İlgili kişiler:** işletmenin çalışanları ve yöneticileri; gerçek kişi olan tedarikçileri ve tedarikçi firmalarda iletişim kurulan kişiler. Hizmet müşteri, misafir, hasta ya da ziyaretçi kaydı tutmak için değildir; bir nota yazılmışsa o kişiler de ilgili kişidir.",
          "**Süre:** sözleşme süresince ve aşağıdaki silme ve iade hükümleri kadar.",
        ] },
        { h: "Biz" },
        { ul: [
          "Verileri yalnızca işletmenin yazılı talimatıyla işleriz. Panelde yaptığın ayarlar ve girdiğin kayıtlar bu talimattır. Kendi amacımız için kullanmayız, satmayız.",
          "Bu verilere erişen kişilerin gizlilik yükümlülüğü vardır; yükümlülük sözleşme bittikten sonra da sürer.",
          "Veri güvenliği için en az işletmenin alacağı düzeyde tedbir alırız: şifreli bağlantı, şifrelerin özetlenerek saklanması, rol bazlı yetki ve işletmeler arası ayrım, belge dosyalarının şifreli saklanması, günlük yedek.",
          "**Ekibinin ve tedarikçilerinin kayıtlarını yalnızca sen istersen açarız.** Destek için işletme sahibinin o sorunla ilgili yazılı isteği (e-posta yeterli) gerekir. Yalnızca sorunun gerektirdiği kayda bakarız; ne zaman ve neye baktığımızı not eder, sana bildiririz. Hesabına girmek için kimsenin şifresini istemeyiz ve değiştirmeyiz.",
          "Bunun iki istisnası var: hizmeti durduran bir arızayı ya da güvenlik sorununu gidermek ve kanunun zorunlu kıldığı haller. Bu durumda da en az veriye bakarız, not ederiz ve kanun engellemiyorsa sana haber veririz.",
          "Alt işleyenlerimiz: verileri Türkiye'de tutan sunucu firması ({{host}}); davet, doğrulama, şifre ve hatırlatma e-postalarını gönderen SenderTR; posta kutumuzu barındıran Turhost. Yeni bir alt işleyen eklersek ya da verinin tutulduğu ülke değişirse sana önceden haber veririz; itiraz edersen sözleşmeyi bitirebilirsin.",
          "**Telefon bildirimi:** bir çalışan kendi cihazında bildirimi açarsa bildirimin başlığı, kısa metni ve cihazının bildirim adresi, cihazına ya da tarayıcısına bağlı bildirim servisinden (Google, Apple, Mozilla ya da Microsoft) geçer. Bu servisler **yurt dışındadır** ve onlarla ayrı bir sözleşmemiz yoktur. Açmak zorunlu değildir; dayanağı çalışanın [ayrı açık rızasıdır](/bildirim-rizasi).",
          "Verilerin hukuka aykırı biçimde ele geçirildiğini öğrenirsek **gecikmeden** işletmene haber veririz. İşletmenin Kurul'a ve ilgililere bildirim yükümlülüğünü yerine getirebilmesi için elimizdeki bilgiyi veririz.",
          "Çalışanlarının ve tedarikçilerinin Kanun'un 11. maddesindeki başvurularını cevaplayabilmen için yardım ederiz.",
          "İstediğinde, makul bir süre içinde, veri işleme faaliyetimizi denetlemene izin veririz.",
        ] },
        { h: "İşletme" },
        { ul: [
          "Çalışanlarını, verilerinin neden tutulduğu, hukuki sebebi ve kimlerle paylaşıldığı konusunda **kendisi** aydınlatır ve bunu veri girmeden önce yapar. Bunun için [çalışan aydınlatma taslağını](/isletmeler-icin-aydinlatma) kullanabilirsin.",
          "Kişisel verisini girdiği tedarikçiyi ya da firma yetkilisini de **kendisi** aydınlatır. Bilgiyi kişinin kendisinden alıyorsa aldığı sırada; başka yerden aldıysa makul sürede, en geç onunla ilk iletişimde.",
          "Tedarikçi kaydına yalnızca sipariş için gereken iletişim bilgisini yazar; mümkünse kişi adı yerine firma adını, kişisel numara yerine iş hattını kullanır. Kimlik numarası, banka bilgisi ya da özel bilgi yazmaz.",
          "Sipariş metnini hangi uygulamadan göndereceğine kendisi karar verir. WhatsApp gibi yurt dışındaki bir hizmeti seçerse bu aktarımın KVKK'ya uygunluğundan kendisi sorumludur.",
          "Yalnızca işin gerektirdiği veriyi girer. Not, açıklama, fotoğraf ve belgelere hastalık ayrıntısı, sağlık raporu, sabıka kaydı, kimlik kartı kopyası gibi özel nitelikli ya da gereksiz veri koymaz.",
          "Liste, not, görev ve eğitim kartlarına müşteri, misafir, hasta, bakılan kişi ya da ziyaretçi adı, telefonu, sağlık ve alerji bilgisi yazmaz, ekibine de yazdırmaz. Yazıldığını görürse siler; panelden silemediği kayıt için bize yazar.",
          "Çalışanlarının ve tedarikçilerinin başvurularını Kanun'daki sürelerde sonuçlandırır.",
        ] },
        { h: "Sözleşme bitince" },
        { ul: [
          "Hesabı kapatmak istersen önce verilerinin bir kopyasını isteyebilirsin. Kapatma talebinden sonra hesaba bağlı verileri en geç 30 gün içinde sileriz; veritabanı yedekleri en çok 14 gün sonra kendiliğinden düşer.",
          "İşletmenin kanunen saklaması gereken kayıtlar için kopyayı kapatmadan önce alması işletmenin sorumluluğundadır.",
          "Silmeyi kayıt altına alırız; kaydı en az 3 yıl saklarız. Ayrıntı: [Saklama ve İmha Politikası](/saklama-ve-imha).",
        ] },
      ],
    },
    {
      id: "hizmet",
      title: "Hizmetin sınırları",
      blocks: [
        { ul: [
          "Hizmeti kesintisiz tutmaya çalışırız, ancak bakım ya da arıza olabilir. Önemli kayıtlarını düzenli olarak dışa aktar.",
          "Ücretsiz deneme boyunca hizmet olduğu gibi sunulur. Kasıt ve ağır kusurumuz dışında dolaylı zararlardan sorumlu olmayız.",
          "Hizmeti kötüye kullanan ya da başkasının verisine erişmeye çalışan hesabı durdurabiliriz.",
        ] },
      ],
    },
    {
      id: "bitis",
      title: "Bitirme ve değişiklik",
      blocks: [
        { p: "İstediğin an bırakabilirsin: {{email}} adresine yazman yeterli. Hizmeti sonlandırırsak en az 30 gün önce haber veririz, bu sürede kayıtlarını alabilirsin." },
        { p: "Bu koşullar değişirse yürürlüğe girmeden önce haber veririz. Türk hukuku uygulanır. Kişisel verilerin ayrıntısı [KVKK aydınlatma metnindedir](/kvkk)." },
      ],
    },
  ],
};

// ─────────────────────────────────────────────────────────────────────────────────────────────
// 3) TELEFON BİLDİRİMİ AÇIK RIZA METNİ. Ayrı metin, ayrı beyan, reddedilebilir, geri alınabilir.
// ─────────────────────────────────────────────────────────────────────────────────────────────
export const PUSH_CONSENT_DOC: LegalDoc = {
  slug: "bildirim-rizasi",
  title: "Telefon Bildirimi için Açık Rıza Metni",
  lead: "Bu metin KVKK aydınlatma metninden ayrıdır ve yalnızca telefon bildirimini açmak istersen geçerlidir. Açmak zorunda değilsin; açmazsan bildirimleri uygulamanın içinde görürsün.",
  sections: [
    {
      id: "konu",
      title: "Neye izin istiyoruz?",
      blocks: [
        { p: "Uygulama kapalıyken bile görev, vardiya, duyuru ve izin kararı gibi bildirimlerin telefonuna ya da tarayıcına gelmesi için cihazının bildirim adresini kaydedip bildirimleri bir bildirim servisi üzerinden göndeririz." },
        { p: "Bildirimlerde reklam yoktur; yalnızca iş akışıyla ilgili bildirimler gelir." },
      ],
    },
    {
      id: "veri",
      title: "Hangi veri, kime gidiyor?",
      blocks: [
        { ul: [
          "**Cihazının bildirim adresi, anahtarları ve tarayıcı bilgisi:** bildirimin hangi cihaza gideceğini gösterir. Biz bunu sunucumuzda saklarız.",
          "**Bildirimin başlığı ve kısa metni:** örneğin görevin adı, vardiya saatin ya da duyuru başlığı. Şifreli gönderilir.",
          "**Gönderimin zamanı ve cihazının bağlı olduğu servis:** servis bunu görür.",
        ] },
        { p: "Bildirim, cihazının üreticisine ya da tarayıcına bağlı bildirim servisinden geçer: Google, Apple, Mozilla ya da Microsoft. Bu servislerin sunucuları **yurt dışındadır**; hangisinin kullanılacağı cihazına ve tarayıcına göre değişir. Bu servislerle aramızda ayrı bir veri koruma sözleşmesi yoktur; servisin kendi koşulları geçerlidir." },
      ],
    },
    {
      id: "risk",
      title: "Muhtemel riskler",
      blocks: [
        { ul: [
          "Bu servislerin bulunduğu ülkelerde kişisel verinin korunması ve hak arama yolları Türkiye'deki kadar güçlü olmayabilir.",
          "Bildirimin içeriği şifreli gittiği için servis onu okuyamaz; ancak cihaz adresini ve bildirimin ne zaman gönderildiğini görebilir.",
          "Telefonunun kilit ekranında bildirimin metni (görev adı, vardiya saati gibi) görünebilir. Telefonu başkası görürse okuyabilir; kilit ekranında bildirim gösterimini cihazının ayarlarından kapatabilirsin.",
          "Bir cihazı başka biriyle paylaşıyorsan bildirim yanlış kişiye görünebilir. Paylaşılan cihazda bildirimi açma.",
        ] },
      ],
    },
    {
      id: "hukuk",
      title: "Hukuki dayanak ve senin seçimin",
      blocks: [
        { p: "Bu aktarım için dayanağımız **açık rızandır** (KVKK m.9/6-a). Rıza vermek tamamen isteğe bağlıdır: vermezsen hizmetin hiçbir yanı kısıtlanmaz, bildirimleri uygulamanın içinde görürsün. Shiftle seni açmaya zorlamaz; işletmenin de bunu senden istememesi gerekir." },
        { note: "Bilmen gereken bir belirsizlik var: Kanun, yurt dışına aktarımda açık rızayı yalnızca arızi, yani düzensiz ve süreklilik taşımayan aktarımlar için kabul ediyor. Telefon bildirimi ise sürekli bir hizmet; bu yüzden rızan bu aktarım için tek başına yeterli sayılmayabilir. Bunu bilerek karar ver; aynı bildirimleri uygulamanın içinde de görürsün. Aktarımın dayanağı değişirse bu metni günceller, seni uygulamadan bilgilendiririz." },
      ],
    },
    {
      id: "geri-alma",
      title: "Rızanı geri alma",
      blocks: [
        { p: "İstediğin an, gerekçe göstermeden geri alabilirsin: zil menüsündeki bildirim satırında **Kapat**'a, sonra **Rızamı geri al** düğmesine bas. Bildirimi açtığın bütün cihazların adresi sunucumuzdan silinir ve hiçbirine bildirim gönderilmez. Yalnız elindeki cihazda kapatmak istersen **Yalnız bu cihazda kapat**'ı seç; bu durumda rızan sürer, öteki cihazların bildirim almaya devam eder. Geri alman, geri almadan önceki işlemleri geçersiz kılmaz." },
        { p: "Verdiğin ve geri aldığın rızanın tarihini, bu metnin sürümünü ve IP adresini (IPv6'da ağ bloğunu) kayıt altına alırız; rızanı doğru aldığımızı gösterebilmek için." },
      ],
    },
    {
      id: "iletisim",
      title: "Soruların için",
      blocks: [
        { p: "{{email}} adresine yazabilirsin. Haklarını ve başvuru yollarını [KVKK aydınlatma metninde](/kvkk) bulursun." },
      ],
    },
  ],
};

// ─────────────────────────────────────────────────────────────────────────────────────────────
// 4) SAKLAMA VE İMHA POLİTİKASI (Silme Yönetmeliği m.6, 7, 11)
// ─────────────────────────────────────────────────────────────────────────────────────────────
export const RETENTION_DOC: LegalDoc = {
  slug: "saklama-ve-imha",
  title: "Saklama ve İmha Politikası",
  lead: "Shiftle'nin hangi veriyi ne kadar tuttuğu, nasıl sildiği ve bunu nasıl kayıt altına aldığı.",
  sections: [
    {
      id: "amac",
      title: "Amaç ve kapsam",
      blocks: [
        { p: "Bu politika, Shiftle'nin veri sorumlusu olduğu veriler (hesap, abonelik, güvenlik kayıtları, bize yazılanlar) ile işletmeler adına veri işleyen olarak sakladığı iş kayıtları için geçerlidir. Uygulanmasından {{name}} sorumludur. İş kayıtlarının ne kadar tutulacağına işletme karar verir; Shiftle bunları onun talimatıyla saklar ve siler." },
      ],
    },
    {
      id: "terimler",
      title: "Terimler ve kayıt ortamları",
      blocks: [
        { ul: [
          "**Silme:** verinin ilgili kullanıcılar için hiçbir şekilde erişilemez ve tekrar kullanılamaz hâle getirilmesi.",
          "**Yok etme:** verinin hiç kimse tarafından erişilemez, geri getirilemez ve kullanılamaz hâle getirilmesi.",
          "**Anonim hâle getirme:** verinin, başka verilerle eşleştirilse bile kimliği belirli ya da belirlenebilir bir kişiyle ilişkilendirilemez hâle getirilmesi.",
          "**İmha:** bunların üçüne birden verilen ad.",
        ] },
        { p: "Verileri şu ortamlarda tutarız: Türkiye'deki sunucumuzun veritabanı, aynı sunucudaki dosya klasörü (açıksa belge ve fotoğraflar), bunların yedekleri ve e-posta kutumuz." },
      ],
    },
    {
      id: "neden",
      title: "Neden saklıyor, neden siliyoruz?",
      blocks: [
        { p: "**Saklama sebepleri:** hizmeti sözleşmeye göre sunmak, hesabın güvenliğini sağlamak, seni bilgilendirdiğimizi ve rızanı aldığımızı gösterebilmek, işletmenin talimatı." },
        { p: "**İmha sebepleri:** işleme amacının ya da sürenin bitmesi, hesabın kapatılması, rızanın geri alınması, haklı bir silme talebi ya da işletmenin talimatı." },
      ],
    },
    {
      id: "sureler",
      title: "Saklama süreleri",
      blocks: [
        { ul: [
          "**Hesap bilgileri:** hesap açık olduğu sürece. Hesabın kapatılma talebinden sonra en geç 30 gün içinde silinir.",
          "**Deneme ve abonelik kayıtları:** hesapla birlikte, en geç hesabın silinmesiyle.",
          "**Güvenlik kayıtları ve okuma/rıza kayıtları:** hesapla birlikte silinir. Telefon bildirimi rızasının kaydı da böyledir.",
          "**Fiyat isteği formu:** gönderildikten en geç 6 ay sonra, 180 günde kendiliğinden silinir.",
          "**Panelden gönderilen öneri ve sorunlar:** hesapla birlikte silinir.",
          "**E-posta yazışmaları:** konu kapandıktan sonra en çok 1 yıl; hesabın silinmesi istenirse hesapla birlikte.",
          "**Telefon bildirimi adresi:** kişi bildirimi kapatınca, hesabı pasife alınınca, bilgileri silinince ya da servis adresi geçersiz sayınca silinir.",
          "**Davet kodu ve bağlantısı:** kod 15 dakika sonra geçersiz olur; özeti hesapla ya da kişi silinince silinir.",
          "**İnternet yokken bekleyen giriş çıkış:** yalnızca kişinin kendi cihazındadır; gönderilince oradan silinir. Sunucu kabul etmezse kişi ekrandan kaldırana kadar cihazda kalır.",
          "**Deneme kartı kodu:** kullanılmış kod, kullanım kaydı olarak kalır. Kartın kime verildiğine dair not, kodu kullanan işletme silinince; kod bir işletmeye bağlanmadıysa son değişiklikten 1 yıl sonra kendiliğinden silinir.",
          "**İşletmenin iş kayıtları (vardiya, giriş çıkış, izin, görev vb.):** işletmenin talimatı süresince; hesabın silinmesiyle en geç 30 gün içinde.",
          "**Tedarikçi bilgileri:** işletme tedarikçiyi silene kadar. Silinince telefon, e-posta ve not hemen kaldırılır. Her şubenin kaydı ayrıdır: aynı firma birden çok şubede yazılıysa her birinden ayrıca silinir. Hiç siparişi yoksa kaydın tamamı silinir; varsa firma adı eski siparişlerde kalır. Bu ad bir kişinin adıysa işletme silmeden önce değiştirebilir; sonradan istenirse işletme sahibinin yazılı isteğiyle biz kaldırırız.",
          "**Stok ve sipariş kayıtları:** işletmenin talimatı süresince. Ürün silinince listeden kalkar ve fire nedenleri silinir; miktar hareketleri ve eski siparişler işletmenin kaydı olarak durur. Gönderilmemiş sipariş taslağı silinince tamamen kaldırılır.",
          "**Yarım kalan stok sayımı:** yalnızca sayan kişinin cihazındadır; sayım kaydedilince ya da baştan başlayınca silinir.",
          "**Veritabanı yedekleri:** 14 gün tutulur, sonra kendiliğinden düşer. Yedek yalnızca arıza hâlinde kullanılır; geri yüklenirse arada yapılmış silmeler yeniden uygulanır.",
          "**Belge dosyalarının yedekleri:** 14 gün.",
          "**İmha kayıtları:** en az 3 yıl. Bu kayıtta ad ya da e-posta yazmaz; silinenin türü, sistemdeki kayıt numarası ve tarih durur.",
        ] },
        { p: "Bir kanun daha uzun süre saklamamızı gerektiriyorsa o kayıt yalnızca o süre kadar saklanır. Şu an bizim kanuni olarak saklamak zorunda olduğumuz bir iş kaydı yoktur." },
      ],
    },
    {
      id: "kisi",
      title: "Çalışan ayrılınca ne olur?",
      blocks: [
        { p: "İşletme, ayrılan bir kişinin hesabını önce kapatır, sonra bilgilerini siler. Silmede kişinin kimliği, izin ve müsaitlik kayıtları, belgeleri, yorumları ve duyuru okuma kayıtları kaldırılır. İşletmenin kayıtları için gereken çalışılan saat satırları **\"Silinen kişi\"** adıyla durur; toplamlar bozulmaz. Bu saatlerde yapılan düzeltmelerin geçmişi de saatlerle birlikte kalır, ama yazılan nedenler silinir. Stok ve sipariş kayıtlarında da adı kalkar, yazdığı fire ve sipariş notları silinir; miktarlar durur. Bu satırlar işletmenin kaydıdır, ne kadar tutulacağına işletme karar verir. İşletme kendi başka kayıtlarıyla kişiyi yine bulabileceği için bu satırlar anonim sayılmaz." },
      ],
    },
    {
      id: "yontem",
      title: "Nasıl siliyoruz?",
      blocks: [
        { ul: [
          "**Silme:** kayıt veritabanından kaldırılır, hiçbir kullanıcı tarafından erişilemez ve tekrar kullanılamaz hâle gelir.",
          "**Belge dosyaları:** şifreli dosya diskten silinir; yedek kopyası 14 gün sonra düşer.",
        ] },
        { p: "Yöntemimiz silmedir; silinen veri yedeklerden de düşünce yok edilmiş olur. Fiyat istekleri ve kart notları her gün kendiliğinden taranır. Kalan kayıtları 3 ayda bir gözden geçirir, silinmesi gerekeni bu yükümlülük doğduktan sonra en geç 3 ay içinde sileriz." },
      ],
    },
    {
      id: "onlemler",
      title: "Önlemler",
      blocks: [
        { ul: [
          "**Teknik:** şifreli bağlantı, şifrelerin geri çevrilemez özetlenmesi, rol bazlı yetki, işletmelerin birbirinden ayrılması, belge dosyalarının şifreli saklanması, günlük yedek.",
          "**İdari:** canlı verilere erişim yalnızca Shiftle'yi işleten kişinin yetkisindedir; işletmelerin iş kayıtları yalnızca işletmenin yazılı isteğiyle, arıza ya da güvenlik sorununda veya kanun zorunlu kılınca açılır ve her erişim not edilir; gerekenden fazla veri istemeyiz; hizmet aldığımız firmalar dışında kimseyle paylaşmayız.",
        ] },
      ],
    },
    {
      id: "kayit",
      title: "Kayıt ve talepler",
      blocks: [
        { p: "İşletme ve kişi silmelerini, fiyat isteği ve kart notu silmelerini türü ve tarihiyle kayıt altına alırız; bu kaydı en az 3 yıl saklarız. İşletmenin panelde kendi kayıtlarını tek tek silmesi işletmenin işlemidir, bu listede yer almaz. Silme ya da yok etme talebini en geç 30 gün içinde sonuçlandırırız. Veri üçüncü kişilere aktarılmışsa onlara da bildiririz." },
        { p: "Talepler için: {{email}}. Haklarının tamamı [KVKK aydınlatma metninde](/kvkk) anlatılıyor." },
        { p: "Bu politika değişirse yeni hâlini bu sayfada, yürürlük tarihiyle yayımlarız." },
      ],
    },
  ],
};

// ─────────────────────────────────────────────────────────────────────────────────────────────
// 5) İŞLETMELER İÇİN ÇALIŞAN AYDINLATMA TASLAĞI. Onay istenmez, yalnız kopyalanıp uyarlanır.
// ─────────────────────────────────────────────────────────────────────────────────────────────
export const EMPLOYER_NOTICE_DOC: LegalDoc = {
  slug: "isletmeler-icin-aydinlatma",
  title: "Çalışanlarına Aydınlatma Taslağı",
  lead: "Shiftle'yi kullanan işletme, çalışanlarının verilerinin sorumlusudur ve onları kendisi aydınlatır. Tedarikçilerin için kısa bir taslak da sayfanın sonundadır. Bu taslak, kendi metnini yazarken başlangıç noktasıdır. Hukuki görüş yerine geçmez; işletmene göre uyarlamalısın.",
  sections: [
    {
      id: "nasil",
      title: "Nasıl kullanırsın?",
      blocks: [
        { ol: [
          "Köşeli parantezli yerleri işletmene göre doldur; yapmadığın bir işlemi silmeyi unutma.",
          "Metni çalışanlarına, veri girmeden **önce** ver (yazılı, e-posta ya da panelden). Kurul'un 2026/347 sayılı kararına göre aydınlatma onaya bağlanmaz; yalnızca \"okudum ve anladım\" gibi bir geri bildirim alabilirsin.",
          "Çalışandan genel bir \"açık rıza\" isteme. İş ilişkisinde rıza özgür iradeye dayanmayabilir; asıl dayanaklar genellikle iş sözleşmesi, kanundan doğan yükümlülükler ve meşru menfaattir. Hangi işlem için hangi dayanağı kullandığını yazılı değerlendir.",
          "Çalışanın Kanun'un 11. maddesindeki başvurularını 30 gün içinde cevapla.",
        ] },
      ],
    },
    {
      id: "taslak",
      title: "Taslak metin",
      blocks: [
        { h: "Veri sorumlusu" },
        { p: "[İşletme unvanı], [adres], [iletişim e-postası]." },
        { h: "Hangi verilerini işliyoruz?" },
        { p: "Ad soyad, iletişim bilgisi, pozisyon ve şube, işe giriş tarihin; vardiya planı; işyerine giriş ve çıkış saatlerin ile molaların, bunlarda yapılan düzeltmeler ve nedenleri; izin ve müsaitlik bilgin; vardiya bırakma ve takas isteklerin; görev, kontrol listesi ve vardiya notu kayıtların; duyuruları okuyup okumadığın; yazdığın stok sayımı, mal kabulü, fire ve siparişler ile bunların zamanı ve notları; eğitim kayıtların, vardiya sonu cevapların ve teşekkürler. [Kullanmadığını sil.] [Kullanıyorsan ekle: saat ücretin, avans ve ek ödemelerin, bahşiş payın, belgelerin.]" },
        { h: "Neden, hangi sebeple?" },
        { ul: [
          "**Çalışma sürelerini ve vardiyaları planlamak, kaydetmek:** iş sözleşmesinin ifası ve işverenin hukuki yükümlülüğü (KVKK m.5/2-c ve ç). [İşletmene göre doğrula.]",
          "**Çalışma sürelerinin ve ücretin belgelenmesi:** kanundan doğan yükümlülük (4857 sayılı İş Kanunu ve ilgili yönetmelikler). [İşletmene göre doğrula.]",
          "**Stok ve sipariş kayıtlarında işlemi kimin yaptığını bilmek:** malzeme takibini yürütmek ve yanlış kaydı düzeltebilmek için işletmenin meşru menfaati (m.5/2-f). Dengeyi yazılı değerlendirdik. [İşletmene göre doğrula.]",
          "**Görev, kontrol listesi, duyuru okuma bilgisi, eğitim ve vardiya sonu cevapları:** işletmenin meşru menfaati (m.5/2-f). Dengeyi yazılı değerlendirdik. [İşletmene göre doğrula.]",
        ] },
        { h: "Kimlerle paylaşıyoruz?" },
        { p: "Adını, pozisyonunu ve yayınlanmış vardiyalarını aynı şubede çalışan ekip arkadaşların da görür. Verilerin, işletmemizin yetkili yöneticileriyle ve yazılım hizmeti aldığımız Shiftle ile (verileri bizim talimatımızla saklar) paylaşılır. [Mali müşavir, SGK gibi yasal alıcıları ekle.] Telefon bildirimi her çalışan için isteğe bağlıdır; seni bu konuda zorlamayız. Açarsan bildirim, yurt dışındaki bildirim servisinden geçer." },
        { h: "Nasıl toplanır, ne kadar saklanır?" },
        { p: "Verilerin sen ve yöneticilerin tarafından uygulamaya girilerek ve giriş çıkışta QR kod okutularak ya da uygulamadaki düğmeye basılarak, elektronik ortamda, tamamen ya da kısmen otomatik yolla toplanır. [Saklama sürelerini ekle ve gerekçesini yaz.]" },
        { h: "Haklarını nasıl kullanırsın?" },
        { p: "Kanun'un 11. maddesi kapsamındaki haklarını kullanmak için [başvuru e-postası/adresi] kanalıyla başvurabilirsin. En geç 30 gün içinde cevap veririz." },
      ],
    },
    {
      id: "tedarikci",
      title: "Tedarikçilerin için kısa taslak",
      blocks: [
        { p: "Yalnızca gerçek kişi olan tedarikçiler ve firmada iletişim kurduğun kişiler için gerekir; bir şirketin genel hattı ve genel e-postası kişisel veri değildir. Bilgiyi kişinin kendisinden alıyorsan o sırada, başka yerden aldıysan en geç ilk iletişimde ver. Onay isteme." },
        { h: "Veri sorumlusu" },
        { p: "[İşletme unvanı], [adres], [iletişim e-postası]." },
        { h: "Hangi verini, neden işliyoruz?" },
        { p: "Adını ya da firmanın adını, sipariş için verdiğin telefon ve e-postayı, teslimat günlerini ve siparişle ilgili notları; sipariş vermek, teslimatı takip etmek ve seninle iletişim kurmak için işliyoruz." },
        { ul: [
          "**Siparişi kendi adına alan tedarikçi için:** sözleşmenin kurulması ve ifası (KVKK m.5/2-c). [İşletmene göre doğrula.]",
          "**Bir firmanın çalışanı ya da temsilcisi için:** siparişi yürütmek ve iletişim kurmakta meşru menfaatimiz (m.5/2-f). [İşletmene göre doğrula.]",
        ] },
        { h: "Nasıl topluyor, kimlerle paylaşıyoruz?" },
        { p: "Bilgini [senden / firmandan] alıp elektronik ortamda, kısmen otomatik yolla kaydediyoruz. İşletmemizin yetkilileri görür; kayıtları bizim talimatımızla saklayan yazılım firmamız Shiftle ile paylaşılır. [Siparişi WhatsApp ya da benzeri yurt dışındaki bir uygulamadan gönderiyorsan bunu ve aktarımın dayanağını yaz.]" },
        { h: "Ne kadar saklanır, haklarını nasıl kullanırsın?" },
        { p: "[Saklama süresini ve gerekçesini yaz.] Kanun'un 11. maddesindeki hakların için [başvuru e-postası/adresi] kanalıyla başvurabilirsin; en geç 30 gün içinde cevap veririz." },
      ],
    },
  ],
};

export const LEGAL_DOCS: Record<string, LegalDoc> = {
  [KVKK_DOC.slug]: KVKK_DOC,
  [TERMS_DOC.slug]: TERMS_DOC,
  [PUSH_CONSENT_DOC.slug]: PUSH_CONSENT_DOC,
  [RETENTION_DOC.slug]: RETENTION_DOC,
  [EMPLOYER_NOTICE_DOC.slug]: EMPLOYER_NOTICE_DOC,
};
