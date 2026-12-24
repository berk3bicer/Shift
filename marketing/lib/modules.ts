// Modül detay sayfalarının içeriği. Uydurma özellik YOK; her özellik MVP/Faz/TR etiketiyle
// birlikte taşınır. DÜRÜSTLÜK: henüz inşa edilmemiş modüller (stok-tedarik)
// `phase` alanı taşır ve sayfada "Yakında" rozetiyle sunulur — "var" gibi anlatılmaz.

/** Dahili faz etiketini müşteri diline çevirir: Faz 2 → Yakında, Faz 3+ → Planlanıyor. */
export function phaseLabel(tag: string): string {
  if (/^Faz 2/.test(tag)) return "Yakında";
  if (/^Faz [3-9]/.test(tag)) return "Planlanıyor";
  return tag;
}

export type ModuleFeature = { title: string; desc: string; tag: "MVP" | "Faz 2" | "Faz 3" | "TR" };
export type ModuleStep = { title: string; desc: string };

export type ModulePage = {
  slug: string;
  name: string;
  /** Mega-menü + grid için tek satır açıklama */
  short: string;
  icon: string; // lucide ikon adı
  accent: "barista" | "kasiyer" | "komi";
  /** Hero fayda başlığı */
  headline: string;
  sub: string;
  /** Dolu = henüz inşa edilmedi → "Yakında" rozeti */
  phase?: "Faz 2 — Yakında" | "Faz 3 — Yakında";
  features: ModuleFeature[];
  how: ModuleStep[];
  /** Türkiye'ye özgü fark (varsa) */
  tr?: { title: string; body: string };
  /** Sayfadaki küçük sahne: aynı an, bugün ve Shiftle ile. Temsili anlatı, müşteri hikâyesi değil. */
  story: { when: string; before: string; after: string };
  /** FeatureMocks / ShiftGrid görsel anahtarı */
  visual: "shiftgrid" | "kanban" | "timeclock" | "pool" | "stock" | "hygiene" | "training" | "documents" | "pulse" | "reports";
};

export const MODULE_PAGES: ModulePage[] = [
  {
    slug: "vardiya",
    name: "Vardiya & Planlama",
    short: "Haftalık çizelgeyi kur, tek tuşla ekibe yayınla.",
    icon: "CalendarDays",
    accent: "barista",
    headline: "Haftalık programı dakikalar içinde kur.",
    sub: "Vardiya WhatsApp gruplarında ve kâğıtta dönmesin. Haftayı tek takvimde kur, tek tuşla yayınla; ekibe bildirim gider.",
    features: [
      { title: "Sürükle-bırak haftalık takvim", desc: "Satırlar kişi, sütunlar gün. Vardiyayı başka güne ya da başka birine sürükle, saati ve pozisyonu tek pencereden değiştir.", tag: "MVP" },
      { title: "Pozisyon bazlı renk kodu", desc: "Barista, garson, kasiyer, komi: her pozisyon kendi renginde. O gün kaç komi var, saymadan görürsün.", tag: "MVP" },
      { title: "Sonraki haftaya aktar", desc: "Bu haftanın vardiyalarını sonraki haftaya taslak olarak kopyala; düzelt, sonra yayınla.", tag: "MVP" },
      { title: "Hafta şablonları", desc: "Düzenini şablon olarak kaydet, istediğin haftaya taslak olarak aç. İzinli kişinin vardiyası açık bırakılır.", tag: "MVP" },
      { title: "Yazdır ya da paylaş", desc: "Haftayı mutfağa asmak için yazdır, gruba atmak için görsel olarak paylaş. İstersen taslakları dışarıda bırak.", tag: "MVP" },
      { title: "Açık vardiya", desc: "Kimseye atanmamış vardiyayı yayınla; aynı pozisyondaki personel havuzdan alır.", tag: "MVP" },
      { title: "Yayınla, ekip görsün", desc: "Vardiyası olana bildirim gider. Herkes şubesinin yayınlanan çizelgesini telefonundan açar, kimin ne zaman geldiğini görür; değiştiremez.", tag: "MVP" },
      { title: "Müsaitlik / izin ayrımı", desc: "Tekrar eden müsaitlik (\"pazartesi okul var\") ile tek seferlik izin ayrı yönetilir.", tag: "MVP" },
      { title: "Çakışma ve İş Kanunu uyarıları", desc: "Çift atama, günlük 11 saat ve haftalık 45 saat aşımı, dinlenme süresi ihlali — planlarken otomatik uyarı.", tag: "TR" },
    ],
    how: [
      { title: "Haftayı aç, vardiyaları ekle", desc: "Gün, saat ve pozisyonu seç; kişiyi hemen ata ya da açık bırak." },
      { title: "Taşı, ata, uyarıları gör", desc: "Vardiyayı başka güne ya da kişiye sürükle; çakışma engellenir, limit aşımı uyarı verir." },
      { title: "Yayınla, ekip haberdar", desc: "Tek tuşla yayınla; vardiyası olanlar bildirimle programını görür." },
    ],
    tr: {
      title: "İş Kanunu'na göre planlama",
      body: "Shiftle, 4857 sayılı İş Kanunu limitlerini planlama anında denetler: günlük 11 saat, haftalık 45 saat ve iki vardiya arası dinlenme süresi. ABD kurallarına göre yazılmış araçlarda bu kontroller yoktur — burada planın daha yayınlanmadan uyumlu olur.",
    },
    story: {
      when: "Pazar akşamı, 22:40",
      before: "Gelecek haftanın programı hâlâ kafanda. Kim sınavda, kim izinde diye mesajları geri sarıyorsun. Sonunda bir fotoğraf atıyorsun; sabah biri “bulanık” yazıyor.",
      after: "Haftayı tek takvimde kuruyorsun. Çakışma engelleniyor, saat aşımı uyarıyor. Yayınla diyorsun, vardiyası olan herkese bildirim gidiyor; mutfağa asılacak kopya da tek düğmeyle çıkıyor.",
    },
    visual: "shiftgrid",
  },
  {
    slug: "gorev",
    name: "Görev & Checklist",
    short: "Görevleri ata, açılış ve kapanış listelerini takip et.",
    icon: "KanbanSquare",
    accent: "kasiyer",
    headline: "Hiçbir iş unutulmasın.",
    sub: "Sözlü iş emri unutulur; kanban kartı unutulmaz. Kim ne yaptı, ne zaman yaptı, fotoğrafı nerede — hepsi kayıtlı.",
    features: [
      { title: "Kanban görev panosu", desc: "Yapılacak → Devam Ediyor → Tamamlandı. Görevler sürükle-bırak ilerler; öncelik ve son tarih üzerinde.", tag: "MVP" },
      { title: "Fotoğraf ve sayı kanıtı", desc: "Tamamlanan göreve fotoğraf eklenir. Listedeki maddeyi istersen fotoğrafla, istersen kasa tutarı gibi bir sayıyla kapattırırsın.", tag: "MVP" },
      { title: "Kişiye ya da pozisyona atama", desc: "Tek kişiye ya da \"tüm baristalar\" gibi pozisyona ata; vardiyadaki herkes görevini bilir.", tag: "MVP" },
      { title: "Vardiyaya bağlı listeler", desc: "Açılış, kapanış ve gün içi listeni bir kez hazırla. Seçtiğin günlerde açılır, o vardiyadaki kişiye düşer. Bitmezse sana haber gelir.", tag: "MVP" },
      { title: "Vardiya notları", desc: "\"Badem sütü bitti, 14:00 rezervasyon var\" — bir vardiyadan diğerine operasyonel not bırak.", tag: "MVP" },
      { title: "Tekrarlayan görevler", desc: "Günlük, haftalık, aylık görevler otomatik oluşur — her sabah elle girmezsin.", tag: "Faz 2" },
    ],
    how: [
      { title: "Görevi oluştur ve ata", desc: "Başlık, kategori, son tarih; kişiye ya da pozisyona ata." },
      { title: "Personel tamamlar, foto ekler", desc: "Görev panoda ilerler; tamamlanınca kanıt fotoğrafı eklenir." },
      { title: "Sen anında görürsün", desc: "Tamamlanma bildirimi atayan yöneticiye düşer; tamamlayan kişi ve saat otomatik kayıtlı." },
    ],
    tr: {
      title: "Listeler kendi kafenin diliyle",
      body: "Açılış ve kapanış listelerini kendi cümlelerinle bir kez yazarsın: vitrin hazırlığı, süt stoğu, kasa açılışı, makine temizliği. Sonra liste seçtiğin günlerde kendiliğinden açılır.",
    },
    story: {
      when: "Sabah 07:10, açılış",
      before: "Süt siparişi verildi mi, makine temizlendi mi belli değil. “Ben yaptım sanıyordum” cümlesi kapı açılmadan geliyor.",
      after: "Açılış listesi, açılışı yapan kişinin telefonunda hazır. İşaretlenen her madde kimin, ne zaman yaptığını yazıyor; istersen fotoğraf da ekleniyor.",
    },
    visual: "kanban",
  },
  {
    slug: "giris-cikis",
    name: "Giriş-Çıkış & Mesai",
    short: "Telefondan giriş-çıkış, ay sonunda hazır mesai hesabı.",
    icon: "Clock",
    accent: "komi",
    headline: "Mesai hesabı elle bitsin.",
    sub: "Personel şube cihazındaki kodu okutur, giriş ve çıkışı kaydolur. Mesai İş Kanunu'na göre hesaplanır, ay sonunda hesap makinesi yok.",
    features: [
      { title: "Telefondan giriş-çıkış", desc: "Personel kendi telefonundan tek dokunuşla giriş ve çıkış yapar; kayıt zaman damgalı.", tag: "MVP" },
      { title: "Şube ekranı", desc: "İşletmendeki bir bilgisayar ya da tablet kodu gösterir, özel donanım gerekmez. Personel bu cihazda hesabına girmez, yalnız telefonuyla okutur.", tag: "MVP" },
      { title: "QR ile giriş-çıkış", desc: "Kod 20 saniyede bir yenilenir, eski kod okunmaz. İstersen giriş ve çıkışı yalnız QR'a bağlarsın.", tag: "MVP" },
      { title: "Kodu okutamayan beklemez", desc: "QR zorunluyken kod okunmazsa personel nedenini seçer, girişi o anki saatle yazılır. Sen onaylar, saati düzeltir ya da reddedersin.", tag: "MVP" },
      { title: "Kaydı elle ekle", desc: "Girişi unutanın ya da telefonu bozulanın kaydını sen eklersin. Elle eklendiği ve nedeni kayıtta yazar.", tag: "MVP" },
      { title: "Kayıt nereden geldi, belli", desc: "Şube ekranı, uygulama ya da elle ekleme: nasıl yapıldığı her giriş ve çıkışın altında durur.", tag: "MVP" },
      { title: "Personel kendi saatini görür", desc: "Ay içinde kaç saat çalıştığını gün gün takip eder. Tahmini kazancını gösterip göstermemek senin kararın.", tag: "MVP" },
      { title: "Geç giriş bildirimi", desc: "Planlanan vardiyadan geç giriş olduğunda yöneticiye bildirim düşer.", tag: "MVP" },
      { title: "Haftalık 45 saat üzeri %50 zamlı", desc: "Fazla mesai İş Kanunu'na göre otomatik işaretlenir ve %50 zamlı hesaplanır.", tag: "TR" },
      { title: "Gece ve hafta sonu çarpanı", desc: "Gece penceresi ve çarpanlar işletme bazında tanımlanır.", tag: "TR" },
      { title: "Resmi tatil çarpanı", desc: "Resmi tatiller ve dini bayramlar tanınır, arifede öğleden sonrası sayılır. Çarpanı sen belirlersin.", tag: "TR" },
      { title: "Bordro özetini dışa aktarma", desc: "Onaylanan dönemin mesai özetini CSV olarak indir.", tag: "MVP" },
    ],
    how: [
      { title: "Kodu okut", desc: "Vardiyaya gelen personel şube ekranındaki kodu telefonuyla okutur ya da uygulamadan giriş yapar." },
      { title: "Puantaj kendiliğinden oluşur", desc: "Her giriş-çıkış zaman damgalı kaydedilir; günlük ve haftalık toplamlar otomatik." },
      { title: "Ay sonu bordroya hazır", desc: "Dönemi onayla; normal saat, fazla mesai ve çarpanlar CSV olarak iner." },
    ],
    tr: {
      title: "4857 sayılı İş Kanunu'na göre hesap",
      body: "Shiftle'nin mesai motoru Türkiye mevzuatına göre çalışır: haftalık 45 saati aşan çalışma %50 zamlı fazla mesaidir, günlük çalışma 11 saati aşamaz. Sonradan çevrilmiş bir hesap değil — motor baştan 4857'ye göre kurgulandı ve hesabı otomatik yapar.",
    },
    story: {
      when: "Ayın son günü",
      before: "Defterdeki saatler, mesajlardaki “geç çıktım”lar ve hesap makinesi. Bir rakam tutmayınca herkes hafızasına güveniyor.",
      after: "Her giriş ve çıkış zaten kayıtlı. 45 saati aşan kısım ayrılmış; dönemi onaylayıp CSV dosyasını indiriyorsun.",
    },
    visual: "timeclock",
  },
  {
    slug: "vardiya-havuzu",
    name: "Vardiya Havuzu",
    short: "Gelemeyen vardiyasını bırakır, uygun biri alır.",
    icon: "ArrowRightLeft",
    accent: "barista",
    headline: "“Bugün gelemiyorum” krize dönüşmesin.",
    sub: "Personel gelemeyeceği vardiyayı havuza sunar, uygun roldeki arkadaşı kapar, sen kontrolü kaybetmeden onaylarsın. WhatsApp'ta “kim benim yerime bakar?” mesajları biter.",
    features: [
      { title: "Vardiya Sun (Give)", desc: "Personel yapamayacağı vardiyayı tek dokunuşla havuza koyar — \"kapılmaya açık\".", tag: "MVP" },
      { title: "Vardiya Kap (Take)", desc: "Açık ya da sunulmuş vardiyayı uygun roldeki personel üstlenir.", tag: "MVP" },
      { title: "Rol bazlı görünürlük", desc: "Barista yalnızca barista vardiyalarını görür — yanlış role vardiya kapılamaz.", tag: "MVP" },
      { title: "Onay modu sen seçersin", desc: "Açık (ekip kendi arasında halleder), Onay Gerekli (her devir senden geçer) ya da Kapalı — kontrol seviyesi işletmenin kararı.", tag: "MVP" },
      { title: "Onay bekleyene bildirim", desc: "Havuzda onay bekleyen bir devir olduğunda yöneticiye bildirim düşer.", tag: "MVP" },
      { title: "Yerine kişi bul", desc: "Vardiyaya gelebilecekleri uygunluğa ve o haftaki saatine göre sıralar, nedenini yazar. Seçtiklerine sor, ilk kabul eden alsın.", tag: "MVP" },
      { title: "Vardiya takası", desc: "İki personel vardiyasını ya da haftasını karşılıklı değiştirir; takas yönetici onayıyla kesinleşir.", tag: "MVP" },
    ],
    how: [
      { title: "Personel vardiyasını sunar", desc: "\"Cumartesi gelemiyorum\" — vardiya havuza düşer, uygun roldekiler görür." },
      { title: "Arkadaşı kapar", desc: "Aynı roldeki müsait personel vardiyayı üstlenmek için tek dokunuş yapar." },
      { title: "Onay moduna göre kesinleşir", desc: "Açık modda anında; Onay Gerekli modda senin onayınla. Her adım kayıtlı." },
    ],
    tr: {
      title: "Her devirde limit yeniden kontrol",
      body: "Vardiyayı kapan kişinin haftalık toplamı İş Kanunu limitlerini aşacaksa Shiftle devri onaylamadan önce uyarır. Takas serbestliği, yasal uyumdan taviz vermez.",
    },
    story: {
      when: "Cumartesi 09:15",
      before: "“Bugün gelemiyorum.” Sen gruba yazıyorsun, üç kişi görüyor, kimse cevap vermiyor. Vardiya sana kalıyor.",
      after: "Vardiya havuza düşüyor, aynı roldekiler görüyor, biri alıyor. İstersen son sözü sen söylüyorsun.",
    },
    visual: "pool",
  },
  {
    slug: "hijyen",
    name: "Hijyen Defteri",
    short: "Dolap sıcaklıkları ve hijyen listeleri, yazdırılabilir kayıtla.",
    icon: "SprayCan",
    accent: "kasiyer",
    headline: "Denetime her an hazır.",
    sub: "Dolap sıcaklığı telefondan yazılır, sınırın dışına çıkarsa haberin olur. Ay sonunda kaydı tek düğmeyle yazdırırsın.",
    features: [
      { title: "Sınırı sen koyarsın", desc: "Her dolap ve vitrin için en az ve en çok değeri yaz. Shiftle değer dayatmaz; doğrusunu sen ya da gıda danışmanın belirler.", tag: "MVP" },
      { title: "Sınır aşılınca haber", desc: "Ölçüm sınırın dışına çıkarsa yöneticiye bildirim gider. Personelin işi durmaz, liste tamamlanır.", tag: "MVP" },
      { title: "Ne yaptın, yeniden ölç", desc: "“Kapı aralıktı, kapattım.” Düzeltme notu ve ikinci ölçüm ilk değerin yanında durur.", tag: "MVP" },
      { title: "Silinmeyen ölçüm", desc: "Yazılan her değer saati ve adıyla kalır. Dünden eski güne kayıt eklenemez, geçmiş kayıt değiştirilemez.", tag: "MVP" },
      { title: "Kendi denetim listen", desc: "Denetçinin baktığı maddeleri bir kez yaz, seçtiğin günlerde ekibe düşsün. İstediğin madde fotoğrafsız kapanmaz.", tag: "MVP" },
      { title: "Yazdırılabilir aylık döküm", desc: "Ayı seç, yazdır ya da PDF olarak kaydet. Sınır dışı ölçümler ve yapılanlar ayrı listede.", tag: "MVP" },
    ],
    how: [
      { title: "Listeyi kur", desc: "Hazır sıcaklık listesini seç, dolaplarını ve sınırlarını yaz." },
      { title: "Ekip ölçüp yazar", desc: "Liste o günün vardiyasındakilere düşer. Saatinde bitmezse haberin olur." },
      { title: "Denetimde yazdır", desc: "Ayı seç, kaydı çıktı al. Kıdemli personel de açabilir." },
    ],
    tr: {
      title: "Kâğıt çizelgenin yerine",
      body: "Gıda Hijyeni Yönetmeliği, işletmelerden büyüklüklerine uygun kayıt tutmasını istiyor. Shiftle bu kaydı düzenli tutmana yardım eder; hangi kayıtların ve değerlerin gerektiğini gıda danışmanınla netleştir.",
    },
    story: {
      when: "Denetim günü",
      before: "Sıcaklık formu rafta, bazı günler boş. Ölçüldüğünü biliyorsun ama gösteremiyorsun.",
      after: "Ayı seçip yazdırıyorsun. Kim, ne zaman, kaç derece ölçmüş; sınır aşılınca ne yapılmış, hepsi kâğıtta.",
    },
    visual: "hygiene",
  },
  {
    slug: "egitim-beceri",
    name: "Eğitim ve Beceri",
    short: "İş kartları, ilk günlerin planı ve kim neyi biliyor tablosu.",
    icon: "GraduationCap",
    accent: "barista",
    headline: "Yeni gelen işi karttan öğrensin.",
    sub: "Espresso nasıl çekilir, kapanışta ne yapılır: bir kez yaz, her yeni gelen aynı karttan öğrensin. Kimin neyi yapabildiği tek tabloda.",
    features: [
      { title: "Adım adım iş kartı", desc: "İşi kısa adımlara böl, fotoğraf ekle, istersen video bağlantısı koy. Ekip telefonundan açar.", tag: "MVP" },
      { title: "Hazır kartlarla başla", desc: "El yıkama, espresso çekme, süt köpürtme, alerjen sorusu, kapanış hazır gelir. Kendi dükkânına göre değiştirirsin.", tag: "MVP" },
      { title: "İlk iki haftanın planı", desc: "Karta gün ver: dükkânı tanımak birinci gün, kapanış ikinci hafta. Yeni başlayan sırayla ilerler, sen nerede kaldığını görürsün.", tag: "MVP" },
      { title: "Göster, onaylansın", desc: "“Denedim, gösterebilirim” der. İşi bilen biri yaptırır, olduysa onaylar.", tag: "MVP" },
      { title: "Kim ne biliyor", desc: "Kişiler ve işler tek tabloda. Bir işi yalnız bir kişi biliyorsa öne çıkar; o kişi izne çıkmadan ikincisini yetiştirirsin.", tag: "MVP" },
      { title: "Yerine kişi ararken not", desc: "Vardiyada bilinmesi gereken işi işaretle. Yerine kişi ararken henüz onaylanmamış olan notuyla gelir; seçmek yine sana kalır.", tag: "MVP" },
    ],
    how: [
      { title: "Kartı yaz", desc: "Hazır karttan başla ya da kendi işini adım adım anlat." },
      { title: "Yeni gelen dener", desc: "Kartı telefonundan okur, vardiyada dener, hazır olunca haber verir." },
      { title: "Bilen onaylar", desc: "İşi yaptırıp onaylarsın, tabloya işlenir." },
    ],
    story: {
      when: "Yeni gelenin ilk günü",
      before: "En iyi baristan bir gün boyunca öğretmenlik yapıyor. Haftaya bir başkası geliyor, aynı şeyler baştan anlatılıyor.",
      after: "İlk günün kartları telefonunda. Okuyor, deniyor, “gösterebilirim” diyor. Sen yalnız olup olmadığına bakıyorsun.",
    },
    visual: "training",
  },
  {
    slug: "belge-takibi",
    name: "Belge Takibi",
    short: "Kimin hangi belgesi eksik, hangisinin süresi doluyor.",
    icon: "FileCheck",
    accent: "komi",
    headline: "Eksik belgeyi denetimden önce gör.",
    sub: "Sözleşme, işe giriş bildirgesi, hijyen eğitimi: kimde var, kimde eksik, hangisinin süresi doluyor, tek tabloda.",
    features: [
      { title: "Kişi kişi tablo", desc: "Belgeyi teslim alınca kutusuna dokun. Eksik ve süresi dolan ilk bakışta ayrılır.", tag: "MVP" },
      { title: "Sık istenen beş belge", desc: "İş sözleşmesi, SGK işe giriş bildirgesi, hijyen eğitimi belgesi, KVKK aydınlatma metni imzası ve İSG eğitimiyle başla; listeyi kendine göre değiştir.", tag: "MVP" },
      { title: "Süresi dolmadan haber", desc: "Son geçerlilik tarihini yaz. 30 gün kala sana ve belgenin sahibine haber gider.", tag: "MVP" },
      { title: "Dosya yüklenmez", desc: "Yalnız var mı yok mu işaretlenir. Kimlik ve sağlık bilgisi içeren kâğıtlar senin dosyanda kalır.", tag: "MVP" },
      { title: "Tabloyu yalnız sahip açar", desc: "Bu sayfa yöneticilere de kapalı. Personel yalnız kendi eksiğini görür.", tag: "MVP" },
      { title: "Çizelgede küçük uyarı", desc: "İstediğin belge için aç: eksiği olan kişiyi planlayan da görür. Vardiyayı engellemez.", tag: "MVP" },
    ],
    how: [
      { title: "Belgeleri seç", desc: "Hazır listeyle başla, gerekmeyeni çıkar." },
      { title: "Teslim aldıkça işaretle", desc: "Süresi olan belgeye son tarihini yaz." },
      { title: "Haberi zamanında al", desc: "Tarih yaklaşınca sana ve kişiye bildirim gelir." },
    ],
    tr: {
      title: "Hangi belge gerekir?",
      body: "Hazır listedeki belgeler Türkiye'deki kafelerde sık istenenlerdir. Senin işletmen için hangilerinin zorunlu olduğunu mali müşavirin ve iş güvenliği uzmanınla netleştir; Shiftle takibini kolaylaştırır.",
    },
    story: {
      when: "Kapıda denetim memuru",
      before: "Hijyen belgeleri bir dosyada, dosya evde. Mert'inki geçen ay dolmuş, kimse fark etmemiş.",
      after: "Tabloda tek kırmızı kutu bile kalmamış. Süresi dolacak olanı bir ay önceden haber almış, yeniletmişsin.",
    },
    visual: "documents",
  },
  {
    slug: "nabiz-takdir",
    name: "Nabız ve Takdir",
    short: "Çıkışta tek soru, emeği geçene teşekkür.",
    icon: "HeartHandshake",
    accent: "kasiyer",
    headline: "Vardiya nasıl geçti, sor.",
    sub: "Çıkış yapan kişiye tek soru gider. Zor geçen günü ve o günün planını yan yana görür, emeği geçene iki satırla teşekkür edersin.",
    features: [
      { title: "Çıkışta tek soru", desc: "“Vardiyan nasıl geçti?” Beş yüzden birine dokunur, isterse not yazar. Cevap vermek zorunlu değil.", tag: "MVP" },
      { title: "Zor günün nedeni yanında", desc: "Düşük geçen günde vardiya boş mu kalmış, geç gelen mi olmuş, aynı satırda yazar.", tag: "MVP" },
      { title: "Hafta hafta karşılaştırma", desc: "Bu haftayı geçen haftayla yan yana görür, düşüşü erken fark edersin.", tag: "MVP" },
      { title: "Teşekkür et", desc: "Kişiyi ve günü seç, iki satır yaz. Bildirimi telefonuna düşer, teşekkürleri kendi sayfasında birikir.", tag: "MVP" },
      { title: "Uzun süredir duymayanlar", desc: "Bir aydır teşekkür almayan varsa hatırlatılır. İstemezsen kapatırsın.", tag: "MVP" },
      { title: "Cevabı kim görür?", desc: "Cevap adıyla yöneticiye gider; isteyen yalnız işletme sahibine gönderir. Ekip birbirininkini görmez.", tag: "MVP" },
    ],
    how: [
      { title: "Çıkış yapılır", desc: "Soru, çıkıştan hemen sonra telefonda belirir." },
      { title: "Haftaya bakarsın", desc: "Düşük geçen gün ve nedeni öne çıkar." },
      { title: "Teşekkürünü yollarsın", desc: "Emeği geçen kişi bildirimle okur." },
    ],
    story: {
      when: "Cumartesi, kapanış sonrası",
      before: "Herkes yorgun çıkıyor, kimse bir şey demiyor. İki hafta sonra biri “ben ayrılıyorum” diyor.",
      after: "Hakan “çok zor” demiş; o gün bir vardiya boş kalmış. Pazar sabahı teşekkür ediyorsun, gelecek cumartesiye bir kişi daha yazıyorsun.",
    },
    visual: "pulse",
  },
  {
    slug: "raporlar",
    name: "Raporlar ve Maliyet",
    short: "Kim kaç saat çalıştı, hafta kaça mal oluyor.",
    icon: "ChartColumn",
    accent: "komi",
    headline: "Ayın saatleri tek bakışta.",
    sub: "Kim kaç saat çalıştı, fazla mesai nerede birikti, gelecek hafta kaça mal olacak: kayıtlar zaten içeride, tabloyu sen kurmazsın.",
    features: [
      { title: "Kişi kişi ay toplamı", desc: "Giriş ve çıkış kayıtlarından gelir. Pozisyonlarına göre gruplu, en uzun çubuk en çok çalışan.", tag: "MVP" },
      { title: "Fazla mesai ayrı renkte", desc: "Haftada 45 saati geçen süre çubuğun ucunda koyu görünür.", tag: "TR" },
      { title: "Hafta seç, kişileri gör", desc: "Bir haftanın sütununa tıkla, yalnız o haftanın saatleri kalsın.", tag: "MVP" },
      { title: "Haftanın maliyeti çizelgede", desc: "Pozisyona ya da kişiye saat ücreti yaz. Haftayı yayınlamadan tahmini işçilik maliyetini görürsün.", tag: "MVP" },
      { title: "Ücretleri yalnız sahip değiştirir", desc: "Kıdemli personel çizelgeyi kurar ama ücreti ve maliyeti görmez.", tag: "MVP" },
      { title: "Kaydı olmayan da yazar", desc: "O ay hiç giriş yapmamış kişiler altta sıralanır, unutulan çıkmaz.", tag: "MVP" },
    ],
    how: [
      { title: "Ekip giriş yapar", desc: "Ayrıca veri girmezsin, rapor puantajdan dolar." },
      { title: "Ayı aç", desc: "Toplam, haftalar ve kişiler aynı ekranda." },
      { title: "Haftayı seç", desc: "Yükselen haftaya tıkla, kimde biriktiğini gör." },
    ],
    story: {
      when: "Ay ortası, kasa başında",
      before: "“Bu ay personele çok mu ödüyoruz?” sorusunun cevabı ay sonuna kalıyor. O zaman da iş işten geçmiş oluyor.",
      after: "Fazla mesainin iki kişide biriktiğini ayın ortasında görüyorsun. Gelecek haftayı ona göre bölüyorsun.",
    },
    visual: "reports",
  },
  {
    slug: "stok-tedarik",
    name: "Stok & Tedarik",
    short: "Stok azalınca uyarı, tedarikçiye dijital sipariş.",
    icon: "Package",
    accent: "komi",
    headline: "Göz kararı biter.",
    sub: "Kahve çekirdeği, süt, şurup — stok göz kararı değil gerçek zamanlı takip edilir; kritik seviyede uyarı gelir, sipariş WhatsApp'ta değil onay akışında döner.",
    phase: "Faz 2 — Yakında",
    features: [
      { title: "Ürün kataloğu + gerçek zamanlı stok", desc: "Hammadde, içecek ve sarf malzemesi kategorileriyle anlık stok seviyeleri.", tag: "Faz 2" },
      { title: "PAR seviyesi uyarısı", desc: "Minimum stok seviyesini tanımla; altına düşünce otomatik uyarı gelir — \"süt bitmiş\" sabah sürprizi olmaz.", tag: "Faz 2" },
      { title: "Fire kaydı ve stok sayımı", desc: "Bozulan, dökülen, SKT'si geçen ürün kaydı; manuel sayım sistem stoğuyla karşılaştırılır.", tag: "Faz 2" },
      { title: "Tedarikçi rehberi", desc: "Fırın, süt, sebze tedarikçilerin; iletişim, teslimat günleri ve anlaşmalı fiyatlar tek yerde.", tag: "Faz 2" },
      { title: "Dijital sipariş + onay akışı", desc: "Sipariş oluştur → yönetici onaylar → tedarikçiye iletilir. Durum takibi: Taslak / Bekliyor / Onaylandı / Yolda / Teslim.", tag: "Faz 2" },
      { title: "Tekrarlayan sipariş şablonu", desc: "Haftalık süt ve kahve siparişini şablona kaydet, tek tıkla yinele.", tag: "Faz 2" },
    ],
    how: [
      { title: "PAR uyarısı gelir", desc: "Badem sütü kritik seviyenin altına düştü — bildirim sende." },
      { title: "Tek tıkla sipariş", desc: "Tedarikçi şablonundan siparişi oluştur, onaya gönder." },
      { title: "Teslimatı kaydet", desc: "Gelen miktarı doğrula; stok otomatik güncellenir." },
    ],
    tr: {
      title: "Ekip + tedarik aynı çatıda",
      body: "Vardiya araçları stok ve tedariğe hiç girmez; satış sistemleri ise kasada kalır. Shiftle, ekip operasyonuyla tedariği aynı çatıda birleştirmeyi hedefliyor. Bu modül yakında geliyor — bugün satın alma kararını çekirdek modüller üzerinden verebilirsin.",
    },
    story: {
      when: "Yoğun bir öğle arası",
      before: "Süt bitmiş. Kim sipariş verecekti, verildi mi, ne zaman gelecek: üç ayrı telefon görüşmesi.",
      after: "Bu modül yakında. Hedef: kritik seviyede uyarı, tek yerden sipariş ve teslimat kaydı.",
    },
    visual: "stock",
  },
];

export function getModule(slug: string) {
  return MODULE_PAGES.find((m) => m.slug === slug);
}

// /moduller genel bakış sayfasındaki "yol haritası" şeridi — detay sayfası OLMAYAN modüller
// (Mesajlaşma, İK vb.). Dürüstlük: durum etiketiyle, link YOK.
export const ROADMAP_MODULES = [
  { name: "Duyuru & Bildirim", desc: "Tek yönlü duyuru ve uygulama içi bildirim, çekirdekte bugün var.", tag: "Çekirdekte" },
  { name: "Mesajlaşma", desc: "Yönetici-personel birebir ve grup mesajlaşması.", tag: "Faz 2" },
  { name: "Devamsızlık ve operasyon özeti", desc: "Çalışma saatleri ve işçilik maliyeti bugün var; devamsızlık ve şube karşılaştırması sırada.", tag: "Faz 2–3" },
  { name: "Dijital personel dosyası", desc: "Belge takibi bugün var; belgenin kendisini güvenle saklamak planlanıyor.", tag: "Faz 3" },
  { name: "Çok Şube", desc: "Şube seçici bugün hazır; merkezi yönetim, konsolide rapor ve şubeler arası transfer planlanıyor.", tag: "Faz 3" },
  { name: "Entegrasyonlar", desc: "POS/adisyon, muhasebe ve e-Fatura entegrasyonları.", tag: "Faz 3–4" },
];
