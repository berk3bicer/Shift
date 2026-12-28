import type { ChecklistDto, ChecklistItemInput, ChecklistRunSummaryDto } from "@/lib/types";

// Tekrar günleri: 0. bit Pazartesi … 6. bit Pazar (sunucudaki ChecklistPlanner ile aynı).
export const DAY_CHIPS = [
  { short: "Pzt", long: "Pazartesi" },
  { short: "Sal", long: "Salı" },
  { short: "Çar", long: "Çarşamba" },
  { short: "Per", long: "Perşembe" },
  { short: "Cum", long: "Cuma" },
  { short: "Cmt", long: "Cumartesi" },
  { short: "Paz", long: "Pazar" },
];
export const EVERY_DAY = 127;

export function repeatLabel(days: number): string {
  if (days === 0) return "Elle başlatılır";
  if (days === EVERY_DAY) return "Her gün";
  if (days === 31) return "Hafta içi";
  if (days === 96) return "Hafta sonu";
  return DAY_CHIPS.filter((_, i) => days & (1 << i)).map((d) => d.short).join(", ");
}

export function runsOn(days: number, dateIso: string): boolean {
  const weekday = (new Date(`${dateIso}T00:00:00Z`).getUTCDay() + 6) % 7;
  return (days & (1 << weekday)) !== 0;
}

/** Bu şubede kullanılabilen şablonlar (ortak + şubenin kendisi). */
export const listsFor = (lists: ChecklistDto[], branchId: string) =>
  lists.filter((c) => !c.branchId || c.branchId === branchId);

/** Bitirme saati geçmiş ve hâlâ açık mı? Saatler duvar saatidir. */
export const isLate = (r: { completedAt: string | null; dueAt: string | null }, now: string) =>
  !r.completedAt && !!r.dueAt && r.dueAt.slice(0, 16) < now;

/** Geçmiş turlarda kaçı bitti. Hiç tur yoksa null. */
export function doneRate(runs: ChecklistRunSummaryDto[], checklistId: string) {
  const mine = runs.filter((r) => r.checklistId === checklistId);
  return mine.length === 0 ? null : { done: mine.filter((r) => r.completedAt).length, total: mine.length };
}

/** "1.250,5" ve "4.5" ikisi de geçerli; geçersizse null. */
export function parseAmount(text: string): number | null {
  const t = text.trim().replace(/\s/g, "");
  // Virgül varsa nokta binliktir. Yalnız nokta varsa üçlü gruplar binlik, gerisi ondalıktır.
  const normal = t.includes(",") ? t.replace(/\./g, "").replace(",", ".") : /^-?\d{1,3}(\.\d{3})+$/.test(t) ? t.replace(/\./g, "") : t;
  if (!/^-?\d+(\.\d+)?$/.test(normal)) return null;
  const n = Math.round(Number(normal) * 100) / 100;
  return Math.abs(n) <= 9_999_999 ? n : null;
}

/** "0 ile 5 °C arası", "en çok -18 °C"; sınır yoksa null. Sunucudaki Measurements.Limits ile aynı. */
export function limitLabel(min: number | null, max: number | null, unit: string | null): string | null {
  if (min !== null && max !== null) return `${formatAmount(min, null)} ile ${formatAmount(max, unit)} arası`;
  if (min !== null) return `en az ${formatAmount(min, unit)}`;
  return max !== null ? `en çok ${formatAmount(max, unit)}` : null;
}

export const isOut = (value: number, min: number | null, max: number | null) =>
  (min !== null && value < min) || (max !== null && value > max);

/** "3,5 °C", "1.250 TL", "1.250,50 TL": para kuruşluysa iki hane yazılır. */
export const formatAmount = (value: number, unit: string | null) => {
  const cents = !!unit && /^(tl|₺)$/i.test(unit.trim()) && !Number.isInteger(value);
  return `${value.toLocaleString("tr-TR", { minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: 2 })}${unit ? ` ${unit}` : ""}`;
};

const check = (text: string): ChecklistItemInput => ({ text, kind: 0, unit: null, min: null, max: null });
const amount = (text: string, unit: string): ChecklistItemInput => ({ text, kind: 1, unit, min: null, max: null });
// Sınırlar boş gelir: doğru değeri işletme ya da danışmanı bilir.
const FRIDGES = [amount("Soğuk dolap", "°C"), amount("Vitrin dolabı", "°C"), amount("Derin dondurucu", "°C")];

const photo = (text: string): ChecklistItemInput => ({ text, kind: 2, unit: null, min: null, max: null });

// Hazır başlangıç listeleri: kısa tutulur, işletme kendine göre düzeltir. `days` boşsa her gün.
export const PRESETS: { label: string; type: number; name: string; logbook?: true; days?: number; items: ChecklistItemInput[] }[] = [
  {
    label: "Açılış",
    type: 0,
    name: "Açılış listesi",
    items: [
      check("Işıkları ve cihazları aç, çalıştığını gör"),
      check("Dünden kalan notları oku"),
      check("Gelen teslimatı say"),
      check("Rafları ve vitrini doldur"),
      check("Girişi ve çalışma alanını temizle"),
      amount("Kasa açılış tutarı", "TL"),
    ],
  },
  {
    label: "Kapanış",
    type: 1,
    name: "Kapanış listesi",
    items: [
      check("Cihazları temizle ve kapat"),
      check("Rafları düzenle, eksikleri yaz"),
      check("Çöpleri çıkar"),
      check("Yerleri ve çalışma yüzeylerini sil"),
      amount("Kasa kapanış tutarı", "TL"),
      check("Elektrik, ışık ve alarmı kontrol et, kapıyı kilitle"),
    ],
  },
  { label: "Sabah sıcaklıkları", type: 0, name: "Sabah sıcaklık kaydı", logbook: true, items: FRIDGES },
  { label: "Akşam sıcaklıkları", type: 1, name: "Akşam sıcaklık kaydı", logbook: true, items: FRIDGES },
  {
    label: "Tuvalet kontrolü",
    type: 2,
    name: "Tuvalet kontrolü",
    items: [check("Sabun ve kâğıdı tamamla"), check("Lavabo ve zemini temizle"), check("Çöpü boşalt")],
  },
  {
    // Resmî bir form değildir; işletme denetçinin baktığı maddeleri kendi ekler.
    label: "Ön denetim",
    type: 2,
    name: "Ön denetim",
    logbook: true,
    days: 16, // cuma
    items: [
      check("Son kullanma tarihlerini kontrol et"),
      check("Açılmış ürünlerin etiketini kontrol et"),
      amount("Soğuk dolap", "°C"),
      amount("Derin dondurucu", "°C"),
      check("Ürünlerin yerinde ve düzgün istiflendiğini kontrol et"),
      photo("Çalışma yüzeyleri temiz"),
      check("El yıkama lavabosunda sabun ve havluyu tamamla"),
      check("Çöp kovalarının temiz ve kapalı olduğunu kontrol et"),
      check("Ekibin hijyen eğitimi belgelerini kontrol et"),
      check("Yangın tüpünün kontrol tarihine bak"),
    ],
  },
];
