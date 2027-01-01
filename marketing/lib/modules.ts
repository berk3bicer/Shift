import { OPERATIONS_ONLY } from "./pilot";

// Modül detay sayfalarının içeriği. Uydurma özellik YOK; her özellik MVP/Faz/TR etiketiyle
// birlikte taşınır. DÜRÜSTLÜK: henüz inşa edilmemiş modüller (stok-tedarik)
// `phase` alanı taşır ve her yerde "Planlanıyor" diye sunulur — "var" gibi anlatılmaz.

/** Dahili faz etiketini müşteri diline çevirir. Tarih verilmediği için "Yakında" denmez. */
export function phaseLabel(tag: string): string {
  return /^Faz [2-9]/.test(tag) ? "Planlanıyor" : tag;
}

export type ModuleFeature = { title: string; desc: string; tag: "MVP" | "Faz 2" | "Faz 3" | "TR" };
export type ModuleStep = { title: string; desc: string };

export type ModulePage = {
  slug: string;
  /** Arama sonucundaki başlık ve açıklama; her sayfada farklı olmalı (scripts/check-seo.mjs). */
  seo: { title: string; description: string };
  /** Okuyanın sıradaki sorusu ve cevabın olduğu sayfa */
  next: { q: string; href: string; label: string }[];
  name: string;
  /** Mega-menü + grid için tek satır açıklama */
  short: string;
  icon: string; // lucide ikon adı
  accent: "barista" | "kasiyer" | "komi";
  /** Hero fayda başlığı */
  headline: string;
  sub: string;
  /** Dolu = henüz inşa edilmedi → "Planlanıyor" rozeti */
  phase?: "Faz 2" | "Faz 3";
  features: ModuleFeature[];
  how: ModuleStep[];
  /** Türkiye'ye özgü fark (varsa) */
  tr?: { title: string; body: string };
  /** Sayfadaki küçük sahne: aynı an, bugün ve Shiftle ile. Temsili anlatı, müşteri hikâyesi değil. */
  story: { when: string; before: string; after: string };
  /** FeatureMocks / ShiftGrid görsel anahtarı */
  visual: "shiftgrid" | "kanban" | "timeclock" | "monthend" | "leave" | "pool" | "stock" | "hygiene" | "training" | "documents" | "pulse" | "reports";
};

const ALL_MODULE_PAGES: ModulePage[] = [
  {
    slug: "vardiya",
    seo: {
      title: "Haftalık vardiya planlama programı | Shiftle",
      description: "Haftalık çizelgede günü, saati ve pozisyonu seç; vardiyayı birine ata ya da açık bırak. Planı yayınladığında ekip programını telefonundan görür.",
    },
    next: [
      { q: "İzinli olan kişi planda nasıl görünür?", href: "/moduller/izin", label: "İzin ve müsaitlik" },
      { q: "Biri son anda gelemezse ne olur?", href: "/moduller/vardiya-havuzu", label: "Vardiya havuzu" },
      { q: "Hazır bir Excel çizelgesi mi arıyorsun?", href: "/kaynaklar/vardiya-cizelgesi", label: "Ücretsiz çizelge dosyası" },
    ],
    name: "Vardiya & Planlama",
    short: "Haftalık çizelgeyi kur, tek tuşla ekibe yayınla.",
    icon: "CalendarDays",
    accent: "barista",
    headline: "Haftalık vardiya planını dakikalar içinde kur.",
    sub: "Vardiya WhatsApp gruplarında ve kâğıtta dönmesin. Haftayı tek takvimde kur, tek tuşla yayınla; ekibe bildirim gider.",
    features: [
      { title: "Sürükle-bırak haftalık takvim", desc: "Satırlar kişi, sütunlar gün. Vardiyayı başka güne ya da başka birine sürükle, saati ve pozisyonu tek pencereden değiştir.", tag: "MVP" },
      { title: "Bir kez yaz, birkaç güne ekle", desc: "Aynı vardiyayı seçtiğin günlere birden ekle. Sık yazdığın saatler hazır gelir; çakışan gün atlanır, hangisi olduğu yazar.", tag: "MVP" },
      { title: "Haftayı yeniden kullan", desc: "Bu haftayı sonrakine taslak olarak aktar ya da düzenini şablon olarak kaydet. İzinli kişinin vardiyası açık bırakılır.", tag: "MVP" },
      { title: "Pozisyon bazlı renk kodu", desc: "Satış, kasa, depo, karşılama: her pozisyon kendi renginde. O gün depoda kaç kişi var, saymadan görürsün.", tag: "MVP" },
      { title: "E-postasını beklemeden ekle", desc: "Kişiyi yalnız adıyla ekle, vardiyasını yaz. Yan yana geldiğinizde kodu telefonuyla okutur, hesabını kendi açar.", tag: "MVP" },
      { title: "Yayınla, ekip görsün", desc: "Vardiyası olana bildirim gider; saati değiştiyse eskisi de yenisi de yazar. Herkes şubesinin yayınlanan çizelgesini telefonundan açar, değiştiremez.", tag: "MVP" },
      { title: "Yazdır ya da paylaş", desc: "Haftayı panoya asmak için yazdır, gruba atmak için görsel olarak paylaş. İstersen taslakları dışarıda bırak.", tag: "MVP" },
      { title: "Müsaitlik / izin ayrımı", desc: "Tekrar eden müsaitlik (\"pazartesi okul var\") ile tek seferlik izin ayrı yönetilir. İzni çizelgedeki kutudan da yazarsın.", tag: "MVP" },
      { title: "Çakışma ve İş Kanunu uyarıları", desc: "Çift atama engellenir. Günlük 11 saat, haftalık 45 saat ve dinlenme süresi aşılırsa planlarken uyarı çıkar.", tag: "TR" },
    ],
    how: [
      { title: "Haftayı aç, vardiyaları ekle", desc: "Gün, saat ve pozisyonu seç; kişiyi hemen ata ya da açık bırak." },
      { title: "Taşı, ata, uyarıları gör", desc: "Vardiyayı başka güne ya da kişiye sürükle; çakışma engellenir, limit aşımı uyarı verir." },
      { title: "Son kez bak, yayınla", desc: "Eksikler ve haber gidecek kişiler tek pencerede çıkar. Yayınla, vardiyası olan programını görsün." },
    ],
    tr: {
      title: "İş Kanunu'na göre planlama",
      body: "Shiftle, 4857 sayılı İş Kanunu limitlerini planlama anında denetler: günlük 11 saat, haftalık 45 saat ve iki vardiya arası dinlenme süresi. Sınırı aşan yer, plan yayınlanmadan çizelgede görünür. Uyarılar yardımcı bilgidir; kararı sen verirsin, hukuki danışmanlığın yerini tutmaz.",
    },
    story: {
      when: "Pazar akşamı, 22:40",
      before: "Gelecek haftanın programı hâlâ kafanda. Kim sınavda, kim izinde diye mesajları geri sarıyorsun. Sonunda bir fotoğraf atıyorsun; sabah biri “bulanık” yazıyor.",
      after: "Haftayı tek takvimde kuruyorsun. Çakışma engelleniyor, saat aşımı uyarıyor. Yayınla diyorsun, vardiyası olan herkese bildirim gidiyor; panoya asılacak kopya da tek düğmeyle çıkıyor.",
    },
    visual: "shiftgrid",
  },
  {
    slug: "gorev",
    seo: {
      title: "Açılış ve kapanış görev takibi | Shiftle",
      description: "Açılış ve kapanış listesini bir kez yaz, vardiyadaki kişinin telefonuna düşsün. Hangi işi kimin, ne zaman bitirdiğini gör.",
    },
    next: [
      { q: "Dolap sıcaklığını da listede tutabilir miyim?", href: "/moduller/hijyen", label: "Hijyen defteri" },
      { q: "Yeni gelen işin nasıl yapıldığını nereden öğrenir?", href: "/moduller/egitim-beceri", label: "Eğitim ve beceri" },
    ],
    name: "Görev & Checklist",
    short: "Görevleri ata, açılış ve kapanış listelerini takip et.",
    icon: "KanbanSquare",
    accent: "kasiyer",
    headline: "Hiçbir iş unutulmasın.",
    sub: "Sözlü iş emri unutulur; kanban kartı unutulmaz. Kim ne yaptı, ne zaman yaptı, fotoğrafı nerede — hepsi kayıtlı.",
    features: [
      { title: "Kanban görev panosu", desc: "Yapılacak → Devam Ediyor → Tamamlandı. Görevler sürükle-bırak ilerler; öncelik ve son tarih üzerinde.", tag: "MVP" },
      { title: "Fotoğraf ve sayı kanıtı", desc: "Tamamlanan göreve fotoğraf eklenir. Listedeki maddeyi istersen fotoğrafla, istersen kasa tutarı gibi bir sayıyla kapattırırsın.", tag: "MVP" },
      { title: "Kişiye ya da pozisyona atama", desc: "Tek kişiye ya da \"tüm kasiyerler\" gibi pozisyona ata; vardiyadaki herkes görevini bilir.", tag: "MVP" },
      { title: "Vardiyaya bağlı listeler", desc: "Alanına göre hazır gelen açılış, kapanış ve gün içi listesini düzenle ya da kendin yaz. Seçtiğin günlerde açılır, o vardiyadaki kişiye düşer. Bitmezse sana haber gelir.", tag: "MVP" },
      { title: "Favori görevler", desc: "Sık verdiğin işleri bir kez kaydet. Gününü seç, işaretlediklerin birden görev olsun.", tag: "MVP" },
      { title: "Vardiya notları", desc: "“Poşet bitti, 14:00'te teslimat var.” Bir vardiyadan diğerine not bırak. Arıza ve biten ürün hallolana kadar listede kalır.", tag: "MVP" },
      { title: "Tekrarlayan görevler", desc: "Günlük, haftalık, aylık görevler otomatik oluşur — her sabah elle girmezsin.", tag: "Faz 2" },
    ],
    how: [
      { title: "Görevi oluştur ve ata", desc: "Başlık, kategori, son tarih; kişiye ya da pozisyona ata." },
      { title: "Personel tamamlar, foto ekler", desc: "Görev panoda ilerler; tamamlanınca kanıt fotoğrafı eklenir." },
      { title: "Sen anında görürsün", desc: "Tamamlanma bildirimi atayan yöneticiye düşer; tamamlayan kişi ve saat otomatik kayıtlı." },
    ],
    tr: {
      title: "Listeler kendi işletmenin diliyle",
      body: "Açılış ve kapanış listelerini kendi cümlelerinle bir kez yazarsın: vitrin hazırlığı, depo sayımı, kasa açılışı, cihaz temizliği. Sonra liste seçtiğin günlerde kendiliğinden açılır.",
    },
    story: {
      when: "Sabah 07:10, açılış",
      before: "Sipariş verildi mi, cihazlar temizlendi mi belli değil. “Ben yaptım sanıyordum” cümlesi kapı açılmadan geliyor.",
      after: "Açılış listesi, açılışı yapan kişinin telefonunda hazır. İşaretlenen her madde kimin, ne zaman yaptığını yazıyor; istersen fotoğraf da ekleniyor.",
    },
    visual: "kanban",
  },
  {
    slug: "giris-cikis",
    seo: {
      title: "QR ile personel giriş çıkış ve puantaj takibi | Shiftle",
      description: "Personel şube ekranındaki QR kodu telefonuyla okutur, giriş ve çıkış saati kaydolur. Saatler puantaj cetveline geçer, 45 saati aşan süre işaretlenir.",
    },
    next: [
      { q: "45 saat ve 11 saat sınırı nereden geliyor?", href: "/kaynaklar/ekip-rehberi#bulgu-1", label: "Kanun maddesi ve kaynağı" },
      { q: "Ay içinde kim kaç saat çalıştı?", href: "/moduller/raporlar", label: "Çalışma saati raporları" },
    ],
    name: "Giriş-Çıkış & Mesai",
    short: "Telefondan giriş-çıkış, ay sonunda hazır mesai hesabı.",
    icon: "Clock",
    accent: "komi",
    headline: "Mesai hesabı elle bitsin.",
    sub: "Personel şube ekranındaki QR kodu kendi telefonuyla okutur, giriş ve çıkışı kaydolur. Mesai İş Kanunu'na göre hesaplanır, ay sonunda hesap makinesi yok.",
    features: [
      { title: "QR ile giriş-çıkış", desc: "Personel şubedeki kodu kendi telefonuyla okutur. Kod 10 saniyede bir yenilenir, eski kod okunmaz. Şubede olmayan giriş yapamasın diye baştan açık gelir, istersen kapatırsın.", tag: "MVP" },
      { title: "Şube ekranı", desc: "İşletmendeki bir bilgisayar ya da tablet kodu gösterir, özel donanım gerekmez. Personel bu cihazda hesabına girmez, yalnız telefonuyla okutur.", tag: "MVP" },
      { title: "Kodu okutamayan beklemez", desc: "Kod okunmazsa personel nedenini seçer, girişi o anki saatle yazılır. Sen onaylar, saati düzeltir ya da reddedersin.", tag: "MVP" },
      { title: "Kaydı elle ekle", desc: "Çıkışı unutulan kayıt açık kalır, süresi tahmin edilmez; doğru saati sen yazarsın. Girişi unutanın kaydını da eklersin, nedeni kayıtta yazar.", tag: "MVP" },
      { title: "Plan ile kayıt yan yana", desc: "Her kaydın yanında vardiyasının saati ve arasındaki fark yazar. Geç geleni, erken çıkanı ve çıkışı eksik olanı ayrı ayrı süzersin; geç girişte bildirim düşer.", tag: "MVP" },
      { title: "İnceleme bekleyenler", desc: "Eksik çıkış, itiraz, izinliyken yapılan giriş: hepsi cetvelin başında adıyla durur. Dokununca kaydı açılır.", tag: "MVP" },
      { title: "Personel kendi saatini görür", desc: "Ay içinde kaç saat çalıştığını gün gün takip eder. Tahmini kazancını gösterip göstermemek senin kararın.", tag: "MVP" },
      { title: "Haftalık 45 saat üzeri %50 zamlı", desc: "Fazla mesai İş Kanunu'na göre otomatik işaretlenir ve %50 zamlı hesaplanır.", tag: "TR" },
      { title: "Gece ve hafta sonu çarpanı", desc: "Gece penceresi ve çarpanlar işletme bazında tanımlanır.", tag: "TR" },
      { title: "Resmi tatil çarpanı", desc: "Resmi tatiller ve dini bayramlar tanınır, arifede öğleden sonrası sayılır. Çarpanı sen belirlersin.", tag: "TR" },
      { title: "Ay sonuna hazır gelir", desc: "Biriken saatler puantaj cetveline ve bordroya kendiliğinden geçer. Ayı oradan kapatırsın.", tag: "MVP" },
    ],
    how: [
      { title: "Kodu okut", desc: "Vardiyaya gelen personel şube ekranındaki kodu telefonuyla okutur." },
      { title: "Puantaj kendiliğinden oluşur", desc: "Her giriş-çıkış zaman damgalı kaydedilir; günlük ve haftalık toplamlar otomatik." },
      { title: "Ay sonu bordroya hazır", desc: "Normal saat, fazla mesai ve çarpanlar ayrılmış gelir. Ekip onaylar, ayı kapatırsın." },
    ],
    tr: {
      title: "4857 sayılı İş Kanunu'na göre hesap",
      body: "Shiftle'nin mesai motoru Türkiye mevzuatına göre çalışır: haftalık 45 saati aşan çalışma %50 zamlı fazla mesaidir, günlük çalışma 11 saati aşamaz. Sonradan çevrilmiş bir hesap değil — motor baştan 4857'ye göre kurgulandı ve hesabı otomatik yapar.",
    },
    story: {
      when: "Ayın son günü",
      before: "Defterdeki saatler, mesajlardaki “geç çıktım”lar ve hesap makinesi. Bir rakam tutmayınca herkes hafızasına güveniyor.",
      after: "Her giriş ve çıkış zaten kayıtlı. 45 saati aşan kısım ayrılmış; eksik kalan tek çıkışı düzeltip ayı kapatıyorsun.",
    },
    visual: "timeclock",
  },
  {
    slug: "ay-sonu",
    seo: {
      title: "Puantaj cetveli, avans ve ay kapanışı | Shiftle",
      description: "Ekip saatini telefonundan onaylar, avans ve kesinti hesaptan düşer. Ayı kapatmadan önce eksik kalan kayıtları tek ekranda gör.",
    },
    next: [
      { q: "Saatler cetvele nasıl geliyor?", href: "/moduller/giris-cikis", label: "QR ile giriş-çıkış" },
      { q: "İzin günleri nasıl hesaplanıyor?", href: "/moduller/izin", label: "İzin ve müsaitlik" },
    ],
    name: "Ay Sonu & Bordro",
    short: "Puantaj cetveli, saat onayı, avans ve ay kapanışı.",
    icon: "Wallet",
    accent: "barista",
    headline: "Ay sonunu dört adımda kapat.",
    sub: "Saatler giriş-çıkıştan gelir, ekip telefonundan onaylar, avans ve kesinti hesaptan düşer. Kapatmadan önce neyin eksik kaldığını tek ekranda görürsün.",
    features: [
      { title: "Eksik kayıt adıyla çıkar", desc: "Çıkışı girilmemiş ya da onayını bekleyen kayıt, kişinin adıyla en başta yazar. Hangi gün olduğu cetvelde işaretlidir, hesabı bozmadan düzeltirsin.", tag: "MVP" },
      { title: "Personel kendi saatini onaylar", desc: "Ay bitince saatleri tek düğmeyle gönderirsin. Herkes gün gün bakar, telefonundan onaylar. Onaylamayan ayı durdurmaz.", tag: "MVP" },
      { title: "Yanlışı günüyle söyler", desc: "Günü seçer, ne olduğunu yazar. İtirazı cetvelde adının altında görür, düzeltip yeniden gönderirsin.", tag: "MVP" },
      { title: "Kişi kişi, gün gün cetvel", desc: "Çalışılan saat, izin, rapor ve resmî tatil tek tabloda. Excel'e iner, yatay A4'e yazdırılır.", tag: "MVP" },
      { title: "Avans isteği telefondan", desc: "Personel tutarı ve nedenini yazar. Tutarı değiştirip onaylar ya da nedeniyle reddedersin. İstemezsen isteği kapatırsın.", tag: "MVP" },
      { title: "Taksitler ayını bilir", desc: "Avansı aylara böl, her taksit kendi ayının hesabına kendiliğinden düşsün.", tag: "MVP" },
      { title: "Kesintinin nedeni yazar", desc: "Neden yazılmadan kesinti eklenmez. Prim ve ek ödeme de aynı yerde, tarihiyle durur.", tag: "MVP" },
      { title: "Yazdırılan hesap pusulası", desc: "Brüt, ekler, kesintiler ve ödenecek tutar tek kâğıtta, imza yerleriyle.", tag: "MVP" },
      { title: "Parayı yalnız sahip yazar", desc: "Avans, kesinti ve ek ödemeyi yalnız işletme sahibi ekler. Personel yalnız kendi hesabını görür.", tag: "MVP" },
    ],
    how: [
      { title: "Eksikleri gör", desc: "Bordro'yu aç. Hangi kayıt kimde kalmış, bekleyen avans var mı, en başta yazar." },
      { title: "Saatleri ekibe gönder", desc: "Herkes kendi ayına telefonundan bakar, onaylar ya da yanlış günü yazar." },
      { title: "Avanslara karar ver", desc: "Bekleyen istek kaldıysa onayla ya da reddet. Onaylanan kendi ayının hesabından düşer." },
      { title: "Ayı kapat", desc: "Cetveli Excel'e indir, isteyene pusulasını yazdır. Unuttuğun bir şey çıkarsa ayı yeniden açarsın." },
    ],
    tr: {
      title: "Mali müşavirine hazır bir ay",
      body: "Ödenecek tutar, saatlerden çıkan brüte ek ödemeyi ekler, avansı ve kesintiyi düşer. Vergi, SGK ve yıllık izin ücreti bu hesapta yok; resmî bordroyu yine mali müşavirin hazırlar. Sen ona toplanmamış saatler değil, dökümü hazır bir ay verirsin.",
    },
    story: {
      when: "Ayın biri, sabah",
      before: "Senin defterinde 172 saat yazıyor, onun notunda 178. Geçen hafta elden verdiğin avansı ikiniz de farklı hatırlıyorsunuz.",
      after: "Saatine ay kapanmadan telefonundan baktı, yanlış günü yazdı, düzelttin. Avansı pusulada tarihiyle duruyor. Konuşacak bir şey kalmıyor.",
    },
    visual: "monthend",
  },
  {
    slug: "vardiya-havuzu",
    seo: {
      title: "Vardiya devri, takas ve yönetici onayı | Shiftle",
      description: "Gelemeyen personel vardiyasını havuza bırakır, aynı pozisyondan biri alır. İstersen her devir senin onayından geçer.",
    },
    next: [
      { q: "Haftalık çizelge nasıl kuruluyor?", href: "/moduller/vardiya", label: "Vardiya ve planlama" },
      { q: "Kimin ne zaman gelemediğini önceden görebilir miyim?", href: "/moduller/izin", label: "İzin ve müsaitlik" },
    ],
    name: "Vardiya Havuzu",
    short: "Gelemeyen vardiyasını bırakır, uygun biri alır.",
    icon: "ArrowRightLeft",
    accent: "barista",
    headline: "“Bugün gelemiyorum” krize dönüşmesin.",
    sub: "Personel gelemeyeceği vardiyayı nedeniyle havuza bırakır, aynı pozisyondaki arkadaşı alır, istersen her devir senin onayından geçer. WhatsApp'ta “kim benim yerime bakar?” mesajları biter.",
    features: [
      { title: "Nedenini yazıp bırakır", desc: "Personel vardiyasını kendi takviminden seçer, neden gelemediğini yazar, havuza bırakır. Yazdığını yalnız yöneticiler görür.", tag: "MVP" },
      { title: "Uygun olan alır", desc: "Bırakılan ya da açık vardiyayı aynı pozisyondaki arkadaşı üstlenir. O gün izinliyse ya da başka vardiyasıyla çakışıyorsa alamaz.", tag: "MVP" },
      { title: "Onay modu sen seçersin", desc: "Açık (ekip kendi arasında halleder), Onay Gerekli (her devir senden geçer) ya da Kapalı — kontrol seviyesi işletmenin kararı.", tag: "MVP" },
      { title: "Onay bekleyene bildirim", desc: "Havuzda onay bekleyen bir devir olduğunda yöneticiye bildirim düşer.", tag: "MVP" },
      { title: "Yerine kişi bul", desc: "Vardiyaya gelebilecekleri uygunluğa ve o haftaki saatine göre sıralar, nedenini yazar. Seçtiklerine sor, ilk kabul eden alsın.", tag: "MVP" },
      { title: "Vardiya takası", desc: "İki personel vardiyasını ya da haftasını karşılıklı değiştirir. Takvimden iki vardiyayı da seçer, isterse not ekler; takas yönetici onayıyla kesinleşir.", tag: "MVP" },
    ],
    how: [
      { title: "Personel vardiyasını bırakır", desc: "Takvimden cumartesiyi seçer, nedenini yazar. Vardiya havuza düşer, aynı pozisyondakiler görür." },
      { title: "Arkadaşı alır", desc: "Aynı pozisyondan biri tek dokunuşla vardiyayı üstlenir." },
      { title: "Onay moduna göre kesinleşir", desc: "Açık modda anında; Onay Gerekli modda senin onayınla. Her adım kayıtlı." },
    ],
    tr: {
      title: "Her devirde limit yeniden kontrol",
      body: "Onay modunda, vardiyayı alacak kişi İş Kanunu sınırlarını aşacaksa bunu onaylamadan önce görürsün. Ekibin kendi arasında hallettiği açık modda da istersen sınırı aşan alımlar senin onayına düşer.",
    },
    story: {
      when: "Cumartesi 09:15",
      before: "“Bugün gelemiyorum.” Sen gruba yazıyorsun, üç kişi görüyor, kimse cevap vermiyor. Vardiya sana kalıyor.",
      after: "Vardiya havuza düşüyor, aynı pozisyondakiler görüyor, biri alıyor. İstersen son sözü sen söylüyorsun.",
    },
    visual: "pool",
  },
  {
    slug: "izin",
    seo: {
      title: "Personel izin ve müsaitlik takibi | Shiftle",
      description: "Telefondan gelen izin talebini kalan gün sayısı ve aynı tarihte izinli olanlarla birlikte gör, öyle karar ver. Yıllık hak işe giriş tarihinden hesaplanır.",
    },
    next: [
      { q: "Yıllık izin hakkı kaç gün?", href: "/kaynaklar/ekip-rehberi#bulgu-2", label: "Kanun maddesi ve kaynağı" },
      { q: "Onaylanan izin çizelgeye nasıl yansıyor?", href: "/moduller/vardiya", label: "Vardiya ve planlama" },
    ],
    name: "İzin & Müsaitlik",
    short: "Kalan izin, talepler ve kim ne zaman gelemiyor.",
    icon: "Palmtree",
    accent: "kasiyer",
    headline: "İzni verirken kalan günü gör.",
    sub: "Talep telefondan gelir. Kaç gün düşeceğini, geriye ne kalacağını ve o günlerde başka kimin izinli olduğunu görerek karar verirsin.",
    features: [
      { title: "Yıllık hak kendiliğinden eklenir", desc: "İşe giriş tarihini bir kez yaz. Her yıl dönümünde 14, 20 ya da 26 gün hesabına eklenir. 18 yaş ve altı ile 50 yaş ve üstü için en az 20 gün işareti var.", tag: "TR" },
      { title: "Tatil günü izinden düşmez", desc: "Hafta tatili ve resmî tatiller sayılmaz. Sayıyı değiştirmek istersen onaylarken yazarsın.", tag: "TR" },
      { title: "Karar verirken hepsi önünde", desc: "Düşecek gün, kalan gün ve aynı tarihlerde izinli olanlar tek pencerede.", tag: "MVP" },
      { title: "Yetmezse uyarır, durdurmaz", desc: "İzni yetmeyen kişinin talebi işaretlenir. Vermek istersen yine verirsin, bakiye eksiye düşer.", tag: "MVP" },
      { title: "İzinliyken iş haberi gelmez", desc: "İzin günü pozisyonuna verilen görevin ve havuzdaki vardiyanın haberi gitmez. Yeni çizelgesi yayınlanınca yine haberi olur.", tag: "MVP" },
      { title: "Kişinin izin kartı", desc: "Kazandığı, kullandığı ve düzelttiğin günler tarih sırasıyla. İzin belgesini yazdırıp imzalatırsın.", tag: "MVP" },
      { title: "Eski izinlerle başla", desc: "Bugüne kadar kalan günü yaz, Shiftle oradan devam etsin. Geçmişi baştan girmezsin.", tag: "MVP" },
      { title: "Okul günü izin değildir", desc: "“Salı günleri dersim var” gibi tekrar eden saatler müsaitlikte durur, sen onaylayınca çizelgede uyarı olarak çıkar.", tag: "MVP" },
      { title: "Çizelge izni bilir", desc: "Onaylanan izin çizelgede görünür. Haftayı aktarırken izinli kişinin vardiyası açık kalır.", tag: "MVP" },
    ],
    how: [
      { title: "İşe giriş tarihini yaz", desc: "Kalan günü de ekle. Bundan sonraki haklar kendiliğinden eklenir." },
      { title: "Talep telefondan gelsin", desc: "Personel tarihi seçer, kaç günü kalacağını görüp gönderir." },
      { title: "Tek pencerede karar ver", desc: "Kalan güne ve o hafta kimlerin olmadığına bak, onayla. Çizelge haberdar olur." },
    ],
    tr: {
      title: "Hak kanundan, karar senden",
      body: "4857 sayılı İş Kanunu'na göre yıllık izin, beş yıla kadar çalışanda en az 14, beş yılı geçende 20, on beş yılı dolduranda 26 gündür; 18 yaş ve altı ile 50 yaş ve üstünde 20 günden az olamaz. Shiftle hakkı işe giriş tarihinden hesaplar; sözleşmende daha fazlası varsa düzeltme olarak eklersin.",
    },
    story: {
      when: "Temmuz, yoğun bir öğle",
      before: "“Benim kaç günüm kalmıştı?” Cevap bir defterde, defter çekmecede. O hafta bir başkasına da söz verdiğini akşam hatırlıyorsun.",
      after: "Talepte yazıyor: altı gün düşecek, sekiz gün kalacak. Aynı hafta Hakan da izinli. Tarihi o an birlikte kaydırıyorsunuz.",
    },
    visual: "leave",
  },
  {
    slug: "hijyen",
    seo: {
      title: "Dijital hijyen defteri ve dolap sıcaklık takibi | Shiftle",
      description: "Dolap sıcaklığı telefondan yazılır. Senin koyduğun sınır aşılınca haberin olur; ilk ölçüm, düzeltme notu ve ikinci ölçüm yan yana durur.",
    },
    next: [
      { q: "Ölçüm listesi ekibe nasıl düşüyor?", href: "/moduller/gorev", label: "Görev ve kontrol listeleri" },
      { q: "Ölçmeyi yeni gelene nasıl öğretirim?", href: "/moduller/egitim-beceri", label: "Eğitim ve beceri" },
    ],
    name: "Hijyen Defteri",
    short: "Dolap sıcaklıkları ve hijyen listeleri, yazdırılabilir kayıtla.",
    icon: "SprayCan",
    accent: "kasiyer",
    headline: "Denetime her an hazır.",
    sub: "Dolap sıcaklığı telefondan yazılır, sınırın dışına çıkarsa haberin olur. Ay sonunda kaydı tek düğmeyle yazdırırsın.",
    features: [
      { title: "Sınırı sen koyarsın", desc: "Her dolap ve vitrin için en az ve en çok değeri yaz. Shiftle değer dayatmaz; doğrusunu sen ya da danışmanın belirler.", tag: "MVP" },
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
      body: "Gıda satıyor ya da sunuyorsan, Gıda Hijyeni Yönetmeliği senden büyüklüğüne uygun kayıt tutmanı istiyor. Shiftle bu kaydı düzenli tutmana yardım eder; hangi kayıtların ve değerlerin gerektiğini gıda danışmanınla netleştir.",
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
    seo: {
      title: "Yeni personel eğitimi ve beceri tablosu | Shiftle",
      description: "İşi adım adım bir karta yaz, yeni gelen telefonundan öğrensin. Kimin hangi işi yapabildiğini tek tabloda gör.",
    },
    next: [
      { q: "Öğrenilen iş günlük listeye nasıl giriyor?", href: "/moduller/gorev", label: "Görev ve kontrol listeleri" },
      { q: "Yerine kişi ararken bu tablo nasıl kullanılıyor?", href: "/moduller/vardiya-havuzu", label: "Vardiya havuzu" },
    ],
    name: "Eğitim ve Beceri",
    short: "İş kartları, ilk günlerin planı ve kim neyi biliyor tablosu.",
    icon: "GraduationCap",
    accent: "barista",
    headline: "Yeni gelen işi karttan öğrensin.",
    sub: "Müşteri nasıl karşılanır, kapanışta ne yapılır: bir kez yaz, her yeni gelen aynı karttan öğrensin. Kimin neyi yapabildiği tek tabloda.",
    features: [
      { title: "Adım adım iş kartı", desc: "İşi kısa adımlara böl, fotoğraf ekle, istersen video bağlantısı koy. Ekip telefonundan açar.", tag: "MVP" },
      { title: "Hazır kartlarla başla", desc: "Alanına göre iş kartları kurulumda gelir: ilk gün, müşteri karşılama, teslimat alma. Kendi işletmene göre değiştirirsin.", tag: "MVP" },
      { title: "İlk iki haftanın planı", desc: "Karta gün ver: işletmeyi tanımak birinci gün, kapanış ikinci hafta. Yeni başlayan sırayla ilerler, sen nerede kaldığını görürsün.", tag: "MVP" },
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
      before: "En iyi çalışanın bir gün boyunca öğretmenlik yapıyor. Haftaya bir başkası geliyor, aynı şeyler baştan anlatılıyor.",
      after: "İlk günün kartları telefonunda. Okuyor, deniyor, “gösterebilirim” diyor. Sen yalnız olup olmadığına bakıyorsun.",
    },
    visual: "training",
  },
  {
    slug: "belge-takibi",
    seo: {
      title: "Personel belge takibi ve süre hatırlatma | Shiftle",
      description: "Kimin hangi belgesi eksik, hangisinin süresi doluyor, tek tabloda gör. Son geçerlilik tarihinden 30 gün önce haber gelir.",
    },
    next: [
      { q: "Yeni başlayana işi nasıl öğretirim?", href: "/moduller/egitim-beceri", label: "Eğitim ve beceri" },
      { q: "Hijyen kayıtları nerede tutuluyor?", href: "/moduller/hijyen", label: "Hijyen defteri" },
    ],
    name: "Belge Takibi",
    short: "Kimin hangi belgesi eksik, hangisinin süresi doluyor.",
    icon: "FileCheck",
    accent: "komi",
    headline: "Eksik belgeyi denetimden önce gör.",
    sub: "Sözleşme, işe giriş bildirgesi, hijyen eğitimi: kimde var, kimde eksik, hangisinin süresi doluyor, tek tabloda. Dosyası da aynı yerde durur.",
    features: [
      { title: "Kişi kişi tablo", desc: "Kutuya dokun: dosyayı ekle ya da elden aldığını işaretle. Eksik ve süresi dolan ilk bakışta ayrılır.", tag: "MVP" },
      { title: "Sık istenen beş belge", desc: "İş sözleşmesi, SGK işe giriş bildirgesi, hijyen eğitimi belgesi, KVKK aydınlatma metni imzası ve İSG eğitimiyle başla; listeyi kendine göre değiştir.", tag: "MVP" },
      { title: "Süresi dolmadan haber", desc: "Son geçerlilik tarihini yaz. 30 gün kala sana ve belgenin sahibine haber gider.", tag: "MVP" },
      { title: "Kişi de gönderebilir", desc: "Telefondan fotoğrafını ya da PDF'ini gönderir, sen kabul eder ya da geri çevirirsin. Dosyalar şifreli saklanır.", tag: "MVP" },
      { title: "Kimin göreceğine sen karar verirsin", desc: "Başta yalnız sahip açar; istersen kendi rolüne bu izni verirsin. Personel yalnız kendi belgelerini görür.", tag: "MVP" },
      { title: "Giriş ve çıkış listesi", desc: "Davet ettiğin kişinin işe giriş listesi kendiliğinden açılır. Biri ayrılırken yapılacaklar da tek listede durur.", tag: "MVP" },
      { title: "Çizelgede küçük uyarı", desc: "İstediğin belge için aç: eksiği olan kişiyi planlayan da görür. Vardiyayı engellemez.", tag: "MVP" },
    ],
    how: [
      { title: "Belgeleri seç", desc: "Hazır listeyle başla, gerekmeyeni çıkar." },
      { title: "Yükle ya da işaretle", desc: "Süresi olan belgeye son tarihini yaz." },
      { title: "Haberi zamanında al", desc: "Tarih yaklaşınca sana ve kişiye bildirim gelir." },
    ],
    tr: {
      title: "Hangi belge gerekir?",
      body: "Hazır listedeki belgeler Türkiye'deki işletmelerde sık istenenlerdir. Senin işletmen için hangilerinin zorunlu olduğunu mali müşavirin ve iş güvenliği uzmanınla netleştir; Shiftle takibini kolaylaştırır. Sağlık raporu ve sabıka kaydı yüklenmez.",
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
    seo: {
      title: "Vardiya sonu geri bildirimi ve teşekkür | Shiftle",
      description: "Çıkış yapan kişiye tek soru gider: vardiyan nasıl geçti? Zor geçen günü planıyla birlikte gör, emeği geçene teşekkür et.",
    },
    next: [
      { q: "Boş kalan vardiyayı kim doldurur?", href: "/moduller/vardiya-havuzu", label: "Vardiya havuzu" },
      { q: "Fazla mesai kimde birikiyor?", href: "/moduller/raporlar", label: "Çalışma saati raporları" },
    ],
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
    seo: {
      title: "Çalışma saati ve fazla mesai raporları | Shiftle",
      description: "Ay içinde kimin kaç saat çalıştığını ve fazla mesainin kimde biriktiğini gör. Rapor giriş-çıkış kayıtlarından kendiliğinden dolar.",
    },
    next: [
      { q: "Bu saatler nasıl kaydediliyor?", href: "/moduller/giris-cikis", label: "QR ile giriş-çıkış" },
      { q: "Gelecek haftayı buna göre nasıl bölerim?", href: "/moduller/vardiya", label: "Vardiya ve planlama" },
    ],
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
    seo: {
      title: "Stok ve tedarik modülü (planlanıyor) | Shiftle",
      description: "Stok ve tedarik henüz kullanıma açılmadı. Planlanan düşük stok uyarısını ve sipariş onayını, bugün kullanabileceğin modülleri gör.",
    },
    next: [
      { q: "Bugün hangi modüller açık?", href: "/moduller", label: "Bütün modüller" },
      { q: "Verilen fiyat neyi kapsıyor?", href: "/fiyatlar", label: "Fiyat ve deneme" },
    ],
    name: "Stok & Tedarik",
    short: "Henüz açık değil. Stok uyarısı ve sipariş onayı planlanıyor.",
    icon: "Package",
    accent: "komi",
    headline: "Stok ve tedarik henüz kullanıma açılmadı.",
    sub: "Düşük stok uyarısı ve sipariş onayı planlanıyor. Bugün söylediğimiz fiyat ve ücretsiz deneme yalnız açık olan modülleri kapsar.",
    phase: "Faz 2",
    features: [
      { title: "Ürün kataloğu + gerçek zamanlı stok", desc: "Ürün, ambalaj ve sarf malzemesi kategorileriyle anlık stok seviyeleri.", tag: "Faz 2" },
      { title: "PAR seviyesi uyarısı", desc: "Minimum stok seviyesini tanımla; altına düşünce otomatik uyarı gelir — \"poşet bitmiş\" sabah sürprizi olmaz.", tag: "Faz 2" },
      { title: "Fire kaydı ve stok sayımı", desc: "Bozulan, dökülen, SKT'si geçen ürün kaydı; manuel sayım sistem stoğuyla karşılaştırılır.", tag: "Faz 2" },
      { title: "Tedarikçi rehberi", desc: "Tedarikçilerin; iletişim, teslimat günleri ve anlaşmalı fiyatlar tek yerde.", tag: "Faz 2" },
      { title: "Dijital sipariş + onay akışı", desc: "Sipariş oluştur → yönetici onaylar → tedarikçiye iletilir. Durum takibi: Taslak / Bekliyor / Onaylandı / Yolda / Teslim.", tag: "Faz 2" },
      { title: "Tekrarlayan sipariş şablonu", desc: "Haftalık siparişini şablona kaydet, tek tıkla yinele.", tag: "Faz 2" },
    ],
    how: [
      { title: "PAR uyarısı gelir", desc: "Poşet stoğu kritik seviyenin altına düştü — bildirim sende." },
      { title: "Tek tıkla sipariş", desc: "Tedarikçi şablonundan siparişi oluştur, onaya gönder." },
      { title: "Teslimatı kaydet", desc: "Gelen miktarı doğrula; stok otomatik güncellenir." },
    ],
    tr: {
      title: "Ekip + tedarik aynı çatıda",
      body: "Hedefimiz ekip operasyonuyla tedariği aynı yerde toplamak. Bu modül henüz açık değil ve bir tarih vermiyoruz; kararını bugün çalışan modüllere bakarak ver.",
    },
    story: {
      when: "Yoğun bir öğle arası",
      before: "Poşet bitmiş. Kim sipariş verecekti, verildi mi, ne zaman gelecek: üç ayrı telefon görüşmesi.",
      after: "Bu modül planlanıyor. Hedef: kritik seviyede uyarı, tek yerden sipariş ve teslimat kaydı.",
    },
    visual: "stock",
  },
];

// Pilot modunda kapanan modüller ve özellikler (lib/pilot.ts). Veri silinmez; bayrak kalkınca hepsi döner.
const PILOT_CLOSED_MODULES = new Set(["ay-sonu", "belge-takibi"]);
const PILOT_HIDDEN_FEATURES = new Set([
  "Fotoğraf ve sayı kanıtı", "Gece ve hafta sonu çarpanı", "Resmi tatil çarpanı",
  "Haftanın maliyeti çizelgede", "Ücretleri yalnız sahip değiştirir",
]);
type PilotText = Partial<Pick<ModulePage, "name" | "short" | "headline" | "sub" | "tr" | "story">> & {
  features?: Record<string, Partial<ModuleFeature>>;
  how?: Record<string, Partial<ModuleStep>>;
};
const PILOT_TEXT: Record<string, PilotText> = {
  gorev: {
    sub: "Sözlü iş emri unutulur; kanban kartı unutulmaz. Kim ne yaptı, ne zaman yaptı — hepsi kayıtlı.",
    how: { "Personel tamamlar, foto ekler": { title: "Personel tamamlar", desc: "Görev panoda ilerler; tamamlayan kişi ve saat kayda geçer." } },
    story: {
      when: "Sabah 07:10, açılış",
      before: "Sipariş verildi mi, cihazlar temizlendi mi belli değil. “Ben yaptım sanıyordum” cümlesi kapı açılmadan geliyor.",
      after: "Açılış listesi, açılışı yapan kişinin telefonunda hazır. İşaretlenen her madde kimin, ne zaman yaptığını yazıyor.",
    },
  },
  "giris-cikis": {
    short: "Telefondan giriş-çıkış, ay sonunda hazır saat toplamı.",
    headline: "Saatler elle yazılmasın.",
    sub: "Personel şube ekranındaki QR kodu kendi telefonuyla okutur, giriş ve çıkışı kaydolur. Haftalık 45 saati aşan süre işaretlenir, ay sonunda hesap makinesi yok.",
    features: {
      "Personel kendi saatini görür": { desc: "Ay içinde kaç saat çalıştığını gün gün takip eder." },
      "Haftalık 45 saat üzeri %50 zamlı": { title: "Haftalık 45 saat üzeri işaretlenir", desc: "Fazla mesai İş Kanunu'na göre otomatik işaretlenir." },
      "Ay sonuna hazır gelir": { desc: "Biriken saatler puantaj cetveline kendiliğinden geçer. Cetveli ekibin onayına gönderir, Excel olarak indirirsin." },
    },
    how: { "Ay sonu bordroya hazır": { title: "Ay sonuna hazır", desc: "Normal saat ve fazla mesai ayrılmış gelir. Ekip onaylar." } },
    tr: {
      title: "4857 sayılı İş Kanunu'na göre uyarı",
      body: "Haftalık 45 saati aşan çalışma fazla mesai olarak işaretlenir, günlük 11 saati aşan çalışma uyarı olarak çıkar. Bunlar yardımcı bilgidir; hukuki danışmanlığın yerini tutmaz.",
    },
    story: {
      when: "Ayın son günü",
      before: "Defterdeki saatler, mesajlardaki “geç çıktım”lar ve hesap makinesi. Bir rakam tutmayınca herkes hafızasına güveniyor.",
      after: "Her giriş ve çıkış zaten kayıtlı. 45 saati aşan kısım ayrılmış; eksik kalan tek çıkışı düzeltiyorsun.",
    },
  },
  hijyen: { features: { "Kendi denetim listen": { desc: "Denetçinin baktığı maddeleri bir kez yaz, seçtiğin günlerde ekibe düşsün." } } },
  "egitim-beceri": { features: { "Adım adım iş kartı": { desc: "İşi kısa adımlara böl, istersen video bağlantısı koy. Ekip telefonundan açar." } } },
  raporlar: {
    name: "Raporlar",
    short: "Kim kaç saat çalıştı, fazla mesai kimde birikti.",
    sub: "Kim kaç saat çalıştı, fazla mesai nerede birikti: kayıtlar zaten içeride, tabloyu sen kurmazsın.",
    story: {
      when: "Ay ortası, kasa başında",
      before: "“Fazla mesai kimde birikiyor?” sorusunun cevabı ay sonuna kalıyor. O zaman da iş işten geçmiş oluyor.",
      after: "Fazla mesainin iki kişide biriktiğini ayın ortasında görüyorsun. Gelecek haftayı ona göre bölüyorsun.",
    },
  },
};

function forPilot(m: ModulePage): ModulePage {
  const o = PILOT_TEXT[m.slug] ?? {};
  return {
    ...m,
    name: o.name ?? m.name, short: o.short ?? m.short, headline: o.headline ?? m.headline, sub: o.sub ?? m.sub, tr: o.tr ?? m.tr, story: o.story ?? m.story,
    features: m.features.filter((f) => !PILOT_HIDDEN_FEATURES.has(f.title)).map((f) => ({ ...f, ...o.features?.[f.title] })),
    how: m.how.map((h) => ({ ...h, ...o.how?.[h.title] })),
  };
}

export const MODULE_PAGES: ModulePage[] = OPERATIONS_ONLY
  ? ALL_MODULE_PAGES.filter((m) => !PILOT_CLOSED_MODULES.has(m.slug)).map(forPilot)
  : ALL_MODULE_PAGES;

export function getModule(slug: string) {
  return MODULE_PAGES.find((m) => m.slug === slug);
}

// /moduller genel bakış sayfasındaki "yol haritası" şeridi — detay sayfası OLMAYAN modüller
// (Mesajlaşma, İK vb.). Dürüstlük: durum etiketiyle, link YOK.
export const ROADMAP_MODULES = [
  { name: "Duyuru & Bildirim", desc: "Duyuru, kim okudu bilgisi ve telefon bildirimi bugün var.", tag: "Çekirdekte" },
  { name: "Mesajlaşma", desc: "Yönetici-personel birebir ve grup mesajlaşması.", tag: "Faz 2" },
  { name: "Devamsızlık ve operasyon özeti", desc: `${OPERATIONS_ONLY ? "Çalışma saatleri" : "Çalışma saatleri ve işçilik maliyeti"} bugün var; devamsızlık ve şube karşılaştırması sırada.`, tag: "Faz 2–3" },
  { name: "Merkezi Yönetim", desc: "Birden çok şube bugün kullanılıyor; birleşik rapor ve şubeler arası transfer planlanıyor.", tag: "Faz 3" },
  { name: "Entegrasyonlar", desc: "Kasa (POS), muhasebe ve e-Fatura entegrasyonları.", tag: "Faz 3–4" },
];
