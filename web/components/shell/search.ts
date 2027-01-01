import { Permission } from "@/lib/permissions";
import { can, isOwner, type Access } from "@/lib/roles";
import { footerNavFor, navFor, type NavItem, type StaffExtras } from "./nav";

// Aramanın bulduğu şeyler: menüdeki sayfalar ve o sayfaların içindeki işler, ayarlar.
// label: ekrandaki ad ya da yapılan iş. hint: ne işe yaradığı, tek cümle. words: insanın yazabileceği öteki sözler.
// at: gidince gösterilecek düğme, başlık ya da alanın ekrandaki TAM adı (lib/spot). Üç nokta menüsündeyse menu o menünün adıdır.
// Ekrandaki ad değişirse burası da değişir: "arama:" testi kaynakta bulunmayan adı yakalar.
// needs/ownerOnly: sayfayı açabilen ama bu işi göremeyenler için. closedInPilot: pilotta çizilmeyen iş.
export type Place = {
  href: string;
  label: string;
  hint: string;
  words?: string;
  at?: string;
  menu?: string;
  needs?: number;
  ownerOnly?: true;
  closedInPilot?: true;
};

const SCHEDULE_MENU = "Çizelge işlemleri";
const CLOCK_MENU = "Puantaj işlemleri";
const TEAM_MENU = "Ekip işlemleri";
const SHEET_MENU = "Cetvel işlemleri";

export const MANAGER_PLACES: Place[] = [
  // Ayarlar
  { href: "/settings", at: "Giriş, çıkış ve mola", label: "Giriş, çıkış ve mola", hint: "QR zorunlu mu, molalar kaydedilsin mi, burada seçersin.", words: "karekod kod düğme yöntem ara dinlenme yemek çay" },
  { href: "/settings", at: "Mola türleri", label: "Mola türleri", hint: "Molanın adı, süresi ve çalışma saatinden düşüp düşmeyeceği.", words: "yemek çay ara dinlenme dakika kesinti" },
  { href: "/settings", at: "Otomatik mola: eşik", label: "Otomatik mola", hint: "Uzun vardiyadan molayı kendiliğinden düşer.", words: "ara dinlenme kesinti" },
  { href: "/settings", at: "Geç giriş toleransı", label: "Geç giriş payı", hint: "Kaç dakikaya kadar geç gelen geç sayılmasın.", words: "tolerans geç kalma gecikme esneklik dakika" },
  { href: "/settings", at: "Erken çıkış toleransı", label: "Erken çıkış payı", hint: "Kaç dakikaya kadar erken çıkan erken sayılmasın.", words: "tolerans esneklik dakika" },
  { href: "/settings", at: "Geç çıkış payı", label: "Geç çıkış payı", hint: "Vardiyadan sonra kalınan sürenin ne zaman onayına düşeceği.", words: "tolerans esneklik fazla süre onay" },
  { href: "/settings", at: "Puantaj yuvarlama", label: "Saatleri yuvarlama", hint: "Giriş ve çıkış saatleri kaç dakikaya yuvarlansın.", words: "puantaj dakika" },
  { href: "/settings", at: "Haftalık mesai eşiği", label: "Fazla mesai sınırı", hint: "Haftada kaç saatten sonrası fazla mesai sayılsın.", words: "eşik 45 saat haftalık çalışma" },
  { href: "/settings", at: "Gece çalışma penceresi", label: "Gece çalışması", hint: "Hangi saatler gece sayılsın.", words: "gece vardiyası saat aralığı" },
  { href: "/settings", at: "Resmi tatil çarpanı", label: "Mesai çarpanları", hint: "Fazla mesai, gece, hafta sonu ve resmî tatil katsayıları.", words: "zam ücret bayram", closedInPilot: true },
  { href: "/settings", at: "Personelin saat ekranı", label: "Personelin saat ekranı", hint: "Personel kazancını telefonunda görsün mü.", words: "ücret kazanç maaş", closedInPilot: true },
  { href: "/settings", at: "Günlük işler", label: "Onaylar kime gitsin?", hint: "Giriş-çıkış, mola, izin ve takas onaylarına kimin bakacağı.", words: "günlük işler bildirim yetki", ownerOnly: true },
  { href: "/settings", at: "Plan yayını", label: "Yayın hatırlatması", hint: "Hafta yayınlanmadıysa sana kaç gün önce haber verilsin.", words: "plan çizelge yayınla bildirim" },
  { href: "/settings", at: "Kanun denetimi", label: "Kanun denetimi", hint: "Çizelgeye İş Kanunu sınırlarına göre ne kadar sıkı bakılsın.", words: "yasal uyarı dinlenme 11 saat gerekçe" },
  { href: "/settings", at: "Vardiya havuzu", label: "Vardiya havuzu kuralı", hint: "Havuzdan alınan vardiya sana sorulsun mu.", words: "takas bırakma alma onay" },
  { href: "/settings", at: "Nabız ve takdir", label: "Vardiya sonu sorusu", hint: "Çıkışta “Vardiyan nasıl geçti?” sorusunu açar ya da kapatır.", words: "nabız takdir memnuniyet anket" },

  { href: "/settings", at: "Hazır kurulum", label: "Hazır kurulum", hint: "Alanına göre hazır pozisyon, liste, görev ve eğitim kartlarını ekler.", words: "şablon örnek sektör alan paket başlangıç", ownerOnly: true },

  // Çizelge
  { href: "/schedule", label: "Vardiya yaz", hint: "Kişinin satırında güne dokun; vardiya ya da izin ekle.", words: "yeni vardiya ekle shift plan program" },
  { href: "/schedule", at: "Haftayı yayınla", label: "Haftayı yayınla", hint: "Taslakları ekibe açar. Önce boş ve sorunlu yerleri gösterir.", words: "plan duyur paylaş taslak gönder" },
  { href: "/schedule", at: "Sonraki haftaya aktar", menu: SCHEDULE_MENU, label: "Sonraki haftaya aktar", hint: "Bu haftanın vardiyalarını gelecek haftaya taslak olarak kopyalar.", words: "kopyala çoğalt tekrar" },
  { href: "/schedule", at: "Şablonlar", menu: SCHEDULE_MENU, label: "Çizelge şablonları", hint: "Haftayı adıyla sakla, sonra tek seferde doldur.", words: "hazır kayıt kopyala" },
  { href: "/schedule", at: "Yazdır ya da paylaş", menu: SCHEDULE_MENU, label: "Çizelgeyi yazdır ya da paylaş", hint: "Kâğıda bas ya da görsel olarak gruba at.", words: "çıktı pdf resim whatsapp" },

  // Puantaj
  { href: "/timeclock", at: "Kayıt ekle", menu: CLOCK_MENU, label: "Elle giriş-çıkış ekle", hint: "Girişini unutan kişinin saatini sen yazarsın.", words: "kayıt unuttu saat düzelt", needs: Permission.ClockFix },
  { href: "/timeclock", at: "QR kodunu göster", menu: CLOCK_MENU, label: "QR kodunu göster", hint: "Ekip okutsun diye giriş-çıkış kodunu bu ekranda açar.", words: "karekod okut" },
  { href: "/timeclock", at: "Hangi kayıtlar", label: "Geç kalanları ve eksikleri süz", hint: "Geç giren, erken çıkan ya da çıkışı eksik kayıtları ayırır.", words: "filtre geç giriş çıkmayan unutan mola plan farkı" },
  { href: "/timeclock", label: "Molalar", hint: "Kim ne zaman molaya çıktı, ne kadar kaldı. Kayıtların yanında yazar.", words: "ara dinlenme" },
  { href: "/sube-ekrani", label: "Tableti giriş ekranı yap", hint: "Bir bilgisayar ya da tablet şubede hep QR kodunu gösterir.", words: "karekod cihaz kiosk kurulum" },
  { href: "/cetvel", at: "Onaya gönder", label: "Saatleri ekibin onayına gönder", hint: "Ay bitince herkes kendi saatini telefonundan onaylar.", words: "mutabakat ay sonu imza" },
  { href: "/cetvel", at: "Excel indir", menu: SHEET_MENU, label: "Puantajı Excel olarak indir", hint: "Ayın saatlerini ve izinlerini dosya olarak alırsın.", words: "dışa aktar muhasebe müşavir çıktı", needs: Permission.Reports | Permission.Pay | Permission.ClockFix },
  { href: "/cetvel", at: "Bordro dosyası", menu: SHEET_MENU, label: "Bordro dosyası", hint: "Bordro programına aktarılacak dosyayı hazırlar.", words: "logo muhasebe müşavir", needs: Permission.Pay, closedInPilot: true },

  // Ekip
  { href: "/ekip", at: "Kişi ekle", label: "Kişi ekle", hint: "Yeni çalışanı ekler. E-postası yoksa davet kodu gösterirsin.", words: "personel davet yeni çalışan işe alım" },
  { href: "/ekip", at: "Listeden ekle", menu: TEAM_MENU, label: "Listeden toplu ekle", hint: "Adları yapıştır, bütün ekibi bir kerede ekle.", words: "personel toplu excel davet" },
  { href: "/ekip", at: "Kişileri göster", label: "Hesabını açmayanlar", hint: "Davetini bekleyenleri gösterir, yeniden davet edersin.", words: "davet kodu bekleyen e-posta" },
  { href: "/ekip", at: "Yeni pozisyon", menu: TEAM_MENU, label: "Pozisyon ekle", hint: "Kasiyer, depo gibi görevleri ve renklerini belirlersin.", words: "görev unvan renk bölüm" },
  { href: "/ekip", at: "Alıştırma ve ayrılış listesi", menu: TEAM_MENU, label: "İşe alıştırma ve ayrılış listesi", hint: "Yeni gelen ve ayrılan kişi için yapılacaklar.", words: "işten ayrılma oryantasyon ayrılan", needs: Permission.Team, ownerOnly: true },
  { href: "/ekip", label: "Kişiyi pasifleştir ya da sil", hint: "Kişiye dokun. Ayrılanın hesabı ve bilgileri kendi sayfasında kapatılır.", words: "işten çıkar ayrılan kaldır kvkk" },
  { href: "/roller", at: "Rol ekle", label: "Rol ekle", hint: "Kimin hangi işi görüp yapabileceğini sen seçersin.", words: "yetki izin yönetici müdür kıdemli" },
  { href: "/subeler", at: "Şube ekle", label: "Şube ekle", hint: "Yeni şubeni adı ve adresiyle eklersin.", words: "mağaza yer işletme" },
  { href: "/training", at: "Yeni kart", label: "Eğitim kartı ekle", hint: "Bir işi adım adım anlat, yeni gelen telefonundan öğrensin.", words: "oryantasyon öğret beceri", needs: Permission.TrainingCards },
  { href: "/training", at: "Kim ne biliyor", label: "Kim ne biliyor", hint: "Kimin hangi işi yapabildiği tek tabloda.", words: "beceri yetkinlik" },
  { href: "/pulse", at: "Teşekkür et", label: "Teşekkür et", hint: "Emeği geçen kişiye kısa bir not gönder.", words: "takdir tebrik" },
  { href: "/documents", at: "Belge ekle", label: "Belge iste", hint: "Ekipten istediğin belgeyi eklersin, eksiği olan görünür.", words: "evrak sağlık hijyen sözleşme dosya", ownerOnly: true, closedInPilot: true },

  // İzin
  { href: "/timeoff", at: "İzin işle", label: "İzin işle", hint: "Talep beklemeden kişinin iznini sen işlersin.", words: "birine izin yaz yıllık izin ekle rapor tatil" },
  { href: "/timeoff", at: "Kalan izin", label: "Kalan izin", hint: "Kimin kaç gün yıllık izni kaldı.", words: "bakiye yıllık hak ediş gün" },
  { href: "/timeoff", at: "Bekleyen", label: "Bekleyen izin talepleri", hint: "Onaylaman ya da reddetmen gereken talepler.", words: "onayla reddet istek" },
  { href: "/availability", at: "Müsaitlik ekle", label: "Müsaitlik ekle", hint: "Kişinin her hafta gelemeyeceği saatleri yazarsın.", words: "okul ders gelemez uygun değil" },

  // Operasyon
  { href: "/dashboard", at: "Dikkat isteyenler", label: "Onay bekleyenler", hint: "Senden karar bekleyen işler ana sayfada toplanır.", words: "onayla talep takas havuz dikkat" },
  { href: "/gunu-kapat", label: "Gün sonu kontrolü", hint: "Çıkış yapmayan, biten ve kalan işler. Bakıp günü kapatırsın.", words: "kapanış akşam yarına taşı" },
  { href: "/tasks", at: "Görev ekle", label: "Görev ekle", hint: "Bir kişiye ya da pozisyona iş verirsin.", words: "iş ata yapılacak" },
  { href: "/tasks", at: "Favoriler", label: "Favori görevler", hint: "Sık verdiğin işleri sakla, tek dokunuşla yeniden ver.", words: "hazır tekrar yıldız" },
  { href: "/checklists", at: "Yeni liste", label: "Kontrol listesi hazırla", hint: "Açılış, kapanış ya da temizlik listesini bir kez yazarsın.", words: "checklist rutin açılış kapanış temizlik", needs: Permission.Checklists },
  { href: "/hygiene", at: "Yazdır", label: "Ölçümleri yazdır", hint: "Ayın sıcaklık ölçümleri ve yapılan işler, kâğıda hazır.", words: "dolap derece ısı denetim çıktı" },
  { href: "/stok", at: "Stok say", label: "Stok say", hint: "Depoyu gezip eldekini yazarsın, azalan kendiliğinden belli olur.", words: "sayım envanter depo miktar" },
  { href: "/stok", at: "Ürün ekle", label: "Stoğa ürün ekle", hint: "Ürünün birimi, depodaki yeri ve ne zaman azaldı sayılacağı.", words: "malzeme envanter depo" },
  { href: "/stok", at: "Siparişler", label: "Siparişler", hint: "Yoldaki siparişler, taslaklar ve gelen mal.", words: "sipariş ver tedarik mal geldi teslimat" },
  { href: "/stok", at: "Tedarikçiler", label: "Tedarikçiler", hint: "Mal aldığın firmalar, telefonları ve teslimat günleri.", words: "toptancı firma tedarik" },
  { href: "/shift-notes", at: "Arşiv", label: "Eski notlar", hint: "Vardiya defterindeki bütün notlarda arama yaparsın.", words: "arşiv geçmiş arıza biten ürün" },
  { href: "/announcements", at: "Duyuru yayınla", label: "Duyuru yayınla", hint: "Bütün şubeye ya da yalnız bugün, yarın çalışanlara yaz.", words: "mesaj haber bildirim" },
  { href: "/announcements", label: "Duyuruyu kim okudu?", hint: "Her duyurunun altında okuyan ve okumayanlar yazar.", words: "görüldü okundu" },

  // Ay sonu
  { href: "/avans", label: "Avans talepleri", hint: "Ekibin istediği avansları onaylar ya da reddedersin.", words: "ödeme kesinti borç", closedInPilot: true },
  { href: "/avans", at: "Kalem ekle", label: "Gider ve prim ekle", hint: "Ücrete eklenecek ya da düşülecek kalemler ve işletme giderleri.", words: "ek ödeme masraf kesinti", ownerOnly: true, closedInPilot: true },
  { href: "/payroll", at: "Bordroları yazdır", menu: "Bordro işlemleri", label: "Bordroları yazdır", hint: "Kişi kişi, günlük dökümlü hesap pusulası.", words: "maaş ücret çıktı", closedInPilot: true },
  { href: "/tips", at: "Pozisyon puanları", label: "Bahşiş puanları", hint: "Bahşişin pozisyonlara göre nasıl bölüneceği.", words: "tip dağıtım pay", closedInPilot: true },
];

export const STAFF_PLACES: Place[] = [
  { href: "/today/clock", label: "Molaya çık", hint: "İşteyken bu ekrandan molanı başlatır ve bitirirsin.", words: "ara dinlenme yemek çay dönüş" },
  { href: "/today/clock", at: "Kodu okutamıyorum", label: "Kodu okutamıyorum", hint: "Nedenini seç, girişin yöneticinin onayına düşsün.", words: "karekod qr kamera internet açılmıyor" },
  { href: "/today/clock", at: "Son kayıtlar", label: "Son giriş ve çıkışlarım", hint: "Son günlerde kaçta girip kaçta çıktığın.", words: "saat geçmiş mola" },
  { href: "/today/shifts/team", label: "Kiminle çalışıyorum?", hint: "Şubenin yayınlanmış haftası, gün gün.", words: "ekip arkadaş program" },
  { href: "/today/pool", at: "Vardiya bırak", label: "Vardiyamı bırak", hint: "Gelemeyeceğin vardiyayı havuza koyarsın, uygun olan alır.", words: "gelemiyorum havuz devret" },
  { href: "/today/pool", at: "Vardiya al", label: "Ek vardiya al", hint: "Havuzdaki açık vardiyalardan sana uygun olanı alırsın.", words: "havuz fazla çalışma" },
  { href: "/today/trades", at: "Takas öner", label: "Takas öner", hint: "Vardiyanı bir arkadaşınla değiştirmek için teklif gönder.", words: "değiştir değiş" },
  { href: "/today/timeoff", at: "Yeni izin talebi", label: "İzin iste", hint: "Günlerini seç, talebin yöneticine gitsin.", words: "yıllık tatil rapor talep" },
  { href: "/today/timeoff", at: "Kalan yıllık iznin", label: "Kalan iznim", hint: "Kaç gün yıllık iznin kaldı.", words: "bakiye gün hak" },
  { href: "/today/availability", at: "Müsait olmadığın saatleri bildir", label: "Gelemeyeceğim saatleri bildir", hint: "Okul, kurs gibi her hafta dolu olduğun saatler.", words: "ders okul uygun değil" },
  { href: "/today/hours", at: "Hafta hafta", label: "Bu ay kaç saat çalıştım?", hint: "Saatlerin hafta hafta, gün gün.", words: "toplam puantaj mesai" },
  { href: "/today/hours", at: "Avans iste", label: "Avans iste", hint: "Tutarı yaz, işletme sahibine gitsin.", words: "para ödeme maaş", closedInPilot: true },
];

export type Hit = Pick<Place, "at" | "menu"> & { href: string; label: string; icon: NavItem["icon"]; hint?: string; page?: string };
type Indexed = Hit & { words?: string };

// Türkçe harfi yazmayan da bulsun: "giris" → "giriş", "izın" → "izin".
const FOLD: Record<string, string> = { ç: "c", ğ: "g", ı: "i", ö: "o", ş: "s", ü: "u", â: "a", î: "i" };
export const fold = (s: string) =>
  s.toLocaleLowerCase("tr-TR").replace(/[çğıöşüâî]/g, (c) => FOLD[c]).replace(/[^a-z0-9]+/g, " ").trim();

// Sözün başı tutar; ekli yazılan da tutar ("molayı", "izinleri").
const matches = (text: string, token: string) =>
  text.split(" ").some((w) => w.startsWith(token) || (w.length >= 4 && token.startsWith(w)));

/** Kişinin gidebileceği her yer: önce sayfalar, sonra içlerindeki işler. */
export function placesFor(me: Access, pilot: boolean, staff?: StaffExtras): Indexed[] {
  const pages = [...navFor(me, staff).flatMap((g) => g.items), ...footerNavFor(me, staff)];
  const inside = (staff ? STAFF_PLACES : MANAGER_PLACES).flatMap((p) => {
    const page = pages.find((i) => i.href === p.href);
    const open = page && (!p.ownerOnly || isOwner(me.roles)) && (p.needs === undefined || can(me, p.needs)) && !(p.closedInPilot && pilot);
    return open ? [{ href: p.href, label: p.label, hint: p.hint, words: p.words, at: p.at, menu: p.menu, icon: page.icon, page: page.label }] : [];
  });
  return [...pages.map(({ href, label, icon }) => ({ href, label, icon })), ...inside];
}

/** Ekipteki kişiler: adıyla aranır, kişi sayfasına gider. Boş aramada çıkmaz (page dolu). */
export const personPlaces = (people: { id: string; fullName: string }[], icon: NavItem["icon"]): Hit[] =>
  people.map((p) => ({ href: `/ekip/${p.id}`, label: p.fullName, icon, page: "Ekip" }));

const MAX_HITS = 8;

/** Boş aramada yalnız sayfalar. Yazılınca her sözü taşıyanlar; adı tutan üstte, açıklaması tutan altta. */
export function search(places: Indexed[], query: string): Hit[] {
  const tokens = fold(query).split(" ").filter(Boolean);
  if (tokens.length === 0) return places.filter((p) => !p.page);
  return places
    .map((p) => {
      const [label, extra, rest] = [fold(p.label), fold(p.words ?? ""), fold(`${p.hint ?? ""} ${p.page ?? ""}`)];
      const scores = tokens.map((t) => (matches(label, t) ? 0 : matches(extra, t) ? 1 : matches(rest, t) ? 2 : 99));
      return { p, score: Math.max(...scores) * 10 + (p.page ? 1 : 0) };
    })
    .filter((x) => x.score < 900)
    .sort((a, b) => a.score - b.score)
    .slice(0, MAX_HITS)
    .map((x) => x.p);
}
