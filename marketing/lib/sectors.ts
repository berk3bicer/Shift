import data from "./sectors.json";

// Sektör sayfalarının içeriği. Pozisyon, liste, görev ve kartlar panelde kurulan paketin aynısıdır (sectors.json,
// API'deki SectorCatalog'dan üretilir; elle değiştirme). Buradaki metin yalnız sitenindir.
// Listelerin resmî ya da yeterli olduğu yazılmaz: örnektir, işletme kendine göre değiştirir.

export type SectorItem = { text: string; unit: string | null };
export type SectorList = { name: string; type: number; position: string | null; days: number; inLogbook: boolean; items: SectorItem[] };
export type SectorTask = { title: string; category: number; position: string | null };
export type SectorCard = { title: string; day: number | null; steps: string[]; neededOnShift: boolean; position: string | null };
export type SectorPack = {
  type: number; name: string; group: number; opens: string; closes: string; note: string | null;
  positions: string[]; lists: SectorList[]; tasks: SectorTask[]; cards: SectorCard[];
};

/** Checklist.Type ve paketteki sıra. */
export const LIST_KIND = { opening: 0, closing: 1, during: 2 } as const;
export const EVERY_DAY = 127;
const DAY_NAMES = ["Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi", "Pazar"];
/** "Her gün" ya da "Cuma". */
export const dayLabel = (days: number) => (days === EVERY_DAY ? "Her gün" : DAY_NAMES.filter((_, i) => days & (1 << i)).join(", "));

/** Paneldeki alan seçiminin grupları (web/lib/price-request.ts). */
export const GROUPS = ["Yeme içme", "Satış", "Hizmet", "Sağlık ve bakım", "Saha ve üretim"];

type Copy = {
  slug: string;
  seo: { title: string; description: string };
  /** Sayfa başlığı */
  headline: string;
  lead: string;
  /** Sektör listesinde tek satır */
  short: string;
  /** Açılış rengi (modül açılışlarındaki marka zeminleri) */
  tone: "crema" | "terra" | "night" | "foam";
  /** Açılışta canlanan liste: paketteki sırası, başladığı saat, ölçü yazılan maddelerin örnek değeri */
  scene: { list: number; at: string; values?: string[] };
};

const COPY: Record<number, Copy> = {
  1: {
    slug: "restoran",
    seo: { title: "Restoran açılış ve kapanış listesi | Shiftle", description: "Mutfak ve salon için ayrı açılış ve kapanış listeleri, sabah ve akşam sıcaklık kaydı, garson ve aşçı pozisyonları. Restoranın için hazır gelir, kendine göre değiştirirsin." },
    headline: "Mutfak ve salon, ayrı listelerle.",
    lead: "Aşçı ocağı açarken garson masaları kurar. İkisinin listesi ayrı gelir, herkes kendi işini görür.",
    short: "Mutfak ve salon için ayrı açılış ve kapanış",
    tone: "terra",
    scene: { list: 0, at: "10:02" },
  },
  0: {
    slug: "kafe",
    seo: { title: "Kafe açılış ve kapanış listesi | Shiftle", description: "Bar açılışı, makine temizliği, vitrin ve kasa için hazır kontrol listeleri. Kafende barista ve servis ekibinin işi vardiyasına göre telefonuna düşer." },
    headline: "Makine ısınırken liste açık.",
    lead: "Barın işi baristaya, salonun işi o vardiyadaki ekibe düşer. Kapanışta makine temizliği akılda tutulmaz.",
    short: "Bar, vitrin ve makine temizliği",
    tone: "crema",
    scene: { list: 0, at: "08:01" },
  },
  3: {
    slug: "hizli-servis",
    seo: { title: "Hızlı servis restoranı kontrol listesi | Shiftle", description: "Izgara ve fritöz açılışı, paket hazırlığı, yemek uygulamaları ve kapanış temizliği için hazır listeler. Hızlı servis ekibinin pozisyonlarıyla birlikte gelir." },
    headline: "Yoğun saat gelmeden her şey yerinde.",
    lead: "Fritöz, sos, paket malzemesi ve yemek uygulamaları açılışta tek tek kontrol edilir. Eksik, sipariş yoğunlaşmadan görülür.",
    short: "Izgara, fritöz ve paket hazırlığı",
    tone: "night",
    scene: { list: 1, at: "10:03", values: ["1.500 TL"] },
  },
  2: {
    slug: "firin-ve-pastane",
    seo: { title: "Fırın ve pastane kontrol listesi | Shiftle", description: "Üretim başlangıcı, tezgâh açılışı, vitrin ve soğuk dolap kaydı için hazır listeler. Fırıncı, pastacı ve tezgâhtarın işi kendi vardiyasına göre ayrılır." },
    headline: "Üretim erken başlar, liste daha erken.",
    lead: "Fırıncı sabah altıda üretimi, tezgâhtar vitrini açar. Yarının hamuru ve özel siparişler listede durur.",
    short: "Üretim, vitrin ve özel siparişler",
    tone: "foam",
    scene: { list: 0, at: "06:00" },
  },
  4: {
    slug: "magaza",
    seo: { title: "Mağaza açılış ve kapanış listesi | Shiftle", description: "Vitrin, reyon, deneme kabini ve kasa için hazır açılış ve kapanış listeleri. Satış danışmanı, kasiyer ve depo pozisyonlarıyla mağazanda hemen kullan." },
    headline: "Kapı açılmadan mağaza hazır.",
    lead: "Vitrin, reyon, kabin ve kasa sırayla kontrol edilir. Akşam kasa farkı, sayan kişinin adıyla kayıtta kalır.",
    short: "Vitrin, reyon, kabin ve kasa",
    tone: "crema",
    scene: { list: 0, at: "10:00" },
  },
  11: {
    slug: "market",
    seo: { title: "Market açılış, kapanış ve tarih kontrol listesi | Shiftle", description: "Reyon, dolap sıcaklığı, kasa ve son kullanma tarihi taraması için hazır listeler. Market ekibinin günlük ve haftalık işi unutulmadan ilerler." },
    headline: "Tarihi geçen ürün rafta kalmasın.",
    lead: "Dolap sıcaklığı sabah ve akşam yazılır, son kullanma taraması her çarşamba kendiliğinden açılır.",
    short: "Reyon, dolap sıcaklığı ve tarih taraması",
    tone: "terra",
    scene: { list: 2, at: "08:06", values: ["3,4 °C", "2,8 °C", "−19 °C"] },
  },
  12: {
    slug: "akaryakit-istasyonu",
    seo: { title: "Akaryakıt istasyonu vardiya devir listesi | Shiftle", description: "Pompa sayacı, kasa devri, tank ölçümü ve saha turu için hazır listeler. İstasyonun gece ve gündüz vardiyası birbirine yazılı devreder." },
    headline: "Vardiya biter, sayaç devredilir.",
    lead: "Pompa sayacı ve kasa her devirde, tank ölçüsü her sabah yazılır. Sabah gelen, geceden ne kaldığını sormadan bilir.",
    short: "Sayaç, kasa devri ve saha turu",
    tone: "night",
    scene: { list: 3, at: "07:10", values: ["12.400 litre", "9.850 litre", "%62"] },
  },
  6: {
    slug: "otel",
    seo: { title: "Otel resepsiyon ve kat hizmetleri listesi | Shiftle", description: "Resepsiyon devri, oda hazırlığı, kahvaltı ve teknik tur için hazır listeler. Otelinde 24 saat süren vardiyalar yazılı notla devreder." },
    headline: "Gece görevlisi giderken not kalır.",
    lead: "Resepsiyon, kat, kahvaltı ve teknik ekip aynı günü farklı listelerle yürütür. Devir notu sabah ekibini bekler.",
    short: "Resepsiyon devri, kat işleri ve teknik tur",
    tone: "foam",
    scene: { list: 1, at: "07:35", values: ["2.300 TL"] },
  },
  13: {
    slug: "kuafor-ve-guzellik",
    seo: { title: "Kuaför ve güzellik salonu kontrol listesi | Shiftle", description: "Salon açılışı, müşteri arası temizlik, alet dezenfeksiyonu ve malzeme kontrolü için hazır listeler. Kuaför ve güzellik ekibine göre ayarlı gelir." },
    headline: "Her müşteriye temiz koltuk.",
    lead: "Müşteri arasında yapılacaklar kısa bir listedir: koltuk, alet, havlu, el. Haftalık malzeme kontrolü pazartesi açılır.",
    short: "Alet temizliği, koltuk ve malzeme",
    tone: "terra",
    scene: { list: 1, at: "14:20" },
  },
  14: {
    slug: "spor-salonu",
    seo: { title: "Spor salonu günlük ve haftalık kontrol listesi | Shiftle", description: "Alet kontrolü, soyunma odası turu ve kapanış için hazır listeler. Bozuk alet erken fark edilir, servise yazılır." },
    headline: "Bozuk aleti üyeden önce sen gör.",
    lead: "Sabah kablo ve pimlere, her çarşamba cıvata ve kayışlara bakılır. Kapanışta önce soyunma odaları gezilir.",
    short: "Alet kontrolü ve soyunma odası turu",
    tone: "crema",
    scene: { list: 3, at: "07:15" },
  },
  15: {
    slug: "klinik",
    seo: { title: "Klinik ve muayenehane açılış kapanış listesi | Shiftle", description: "Oda hazırlığı, sterilizasyon cihazı, ilaç dolabı sıcaklığı ve atık ayırma için hazır listeler. Klinik ekibinin düzeni için; hasta bilgisi tutulmaz." },
    headline: "İlk randevudan önce odalar hazır.",
    lead: "Listeler yalnız oda, cihaz ve malzeme içindir. Hasta bilgisi Shiftle’ye yazılmaz, kendi sisteminde kalır.",
    short: "Oda, cihaz ve malzeme düzeni",
    tone: "foam",
    scene: { list: 1, at: "08:32", values: ["4,6 °C"] },
  },
  16: {
    slug: "bakim-merkezi",
    seo: { title: "Bakım merkezi vardiya devir listesi | Shiftle", description: "Sabah ve gece devri, çağrı zilleri, ortak alan temizliği ve haftalık güvenlik turu için hazır listeler. Bakım merkezinde ekip düzeni için." },
    headline: "Gece ile sabah arasında boşluk kalmaz.",
    lead: "Çağrı zilleri her devirde kontrol edilir, gece kapı ve pencereler gezilir. Bakım kaydı ve kişi bilgisi kendi sisteminde kalır.",
    short: "Gece devri, ortak alan ve güvenlik turu",
    tone: "night",
    scene: { list: 0, at: "08:00" },
  },
  17: {
    slug: "temizlik",
    seo: { title: "Temizlik ekibi iş ve kontrol listesi | Shiftle", description: "İşe çıkış, ofis ve tuvalet temizliği, işten ayrılma için hazır listeler. Temizlik ekibin farklı yerlerde çalışırken iş aynı sırayla yapılır." },
    headline: "Ekip sahada, liste cebinde.",
    lead: "Her adreste aynı sıra: anahtar, malzeme, temizlik, son tur. Sen gitmeden işin bittiğini görürsün.",
    short: "İşe çıkış, ofis temizliği ve son tur",
    tone: "crema",
    scene: { list: 1, at: "18:10" },
  },
  18: {
    slug: "guvenlik",
    seo: { title: "Güvenlik nöbet devir ve devriye listesi | Shiftle", description: "Nöbet devri, devriye turu, telsiz ve kamera kontrolü için hazır listeler. 24 saat süren güvenlik vardiyalarını planla, devri yazılı yap." },
    headline: "Nöbet devri sözde kalmasın.",
    lead: "Anahtarlar her devirde sayılır, telsiz ve kameralar her sabah denenir. Resmî defterlerin yerini almaz, onların yanında ekibin düzenini tutar.",
    short: "Nöbet devri, devriye ve donanım",
    tone: "night",
    scene: { list: 2, at: "02:10" },
  },
  7: {
    slug: "uretim",
    seo: { title: "Üretim vardiya başlangıç ve devir listesi | Shiftle", description: "Makine başlangıç kontrolü, üretim ve duruş kaydı, kalite turu ve vardiya sonu için hazır listeler. Üretim ekibinde vardiya devri yazılı olur." },
    headline: "Makine başında net devir.",
    lead: "Başlangıç kontrolü, sağlam ve hatalı adet, duruş nedeni. Sonraki vardiya makineyi hangi hâlde aldığını bilir.",
    short: "Makine kontrolü, adet ve duruş kaydı",
    tone: "terra",
    scene: { list: 1, at: "15:50", values: ["480 adet", "6 adet", "12 dk"] },
  },
  19: {
    slug: "depo-ve-lojistik",
    seo: { title: "Depo ve forklift günlük kontrol listesi | Shiftle", description: "Mal kabul, forklift günlük kontrolü, sevkiyat ve depo kapanışı için hazır listeler. Depo görevlisi, operatör ve şoför pozisyonlarıyla birlikte gelir." },
    headline: "Forklift çalışmadan önce bir dakika.",
    lead: "Fren, korna, çatal ve kaçak her sabah kontrol edilir. Gelen palet ve çıkan koli aynı gün yazılır.",
    short: "Forklift, mal kabul ve sevkiyat",
    tone: "crema",
    scene: { list: 1, at: "08:04" },
  },
};

export type Sector = SectorPack & Copy;

const packs: SectorPack[] = data;
export const SECTORS: Sector[] = packs.filter((p) => p.type in COPY).map((p) => ({ ...p, ...COPY[p.type] }));
/** Listede olmayan alan: kurulumda "Diğer" seçilir, sayfası yoktur. */
export const OTHER = packs.find((p) => p.type === 10)!;

export const sectorBySlug = (slug: string) => SECTORS.find((s) => s.slug === slug);
/** "24 saat açık" ya da "10:00–23:00". */
export const hoursLabel = (s: Pick<SectorPack, "opens" | "closes">) => (s.opens === s.closes ? "24 saat açık" : `${s.opens}–${s.closes}`);

const hour = (t: string) => Number(t.slice(0, 2)) + Number(t.slice(3)) / 60;
/** Açık olduğu saatlerin 24 saatlik eksendeki yeri, yüzde. */
export function openSpan(s: Pick<SectorPack, "opens" | "closes">) {
  if (s.opens === s.closes) return { left: 0, width: 100 };
  const from = hour(s.opens);
  const to = hour(s.closes) || 24;
  return { left: (from / 24) * 100, width: ((to - from) / 24) * 100 };
}
