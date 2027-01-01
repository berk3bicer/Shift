import { addDaysIso, formatDayLong } from "./date";
import { formatNumber } from "./format";
import { StockOrderStatus, StockState } from "./types";
import type { StockItemDto, StockOrderDto, StockOrderLineDto, SupplierDto } from "./types";

// Stok ekranlarının ortak hesabı. Durum ve öneri sunucudan gelir (StockRules), burada yeniden hesaplanmaz.

const MAX_QUANTITY = 100_000;
const round2 = (n: number) => Math.round(n * 100) / 100;

/** "12,5" → 12.5 · "1.250" → 1250 · boş → null · okunamayan ya da sınır dışı → NaN. */
export function parseQuantity(text: string): number | null {
  const t = text.trim();
  if (!t) return null;
  const plain = t.includes(",") || /^[1-9]\d{0,2}(\.\d{3})+$/.test(t) ? t.replace(/\./g, "").replace(",", ".") : t;
  if (!/^\d+(\.\d{1,2})?$/.test(plain)) return NaN;
  const n = Number(plain);
  return n <= MAX_QUANTITY ? n : NaN;
}

/** Miktar kutusuna yazılacak hâli: binlik ayırıcı olmadan, virgüllü. */
export const quantityInput = (n: number | null) => (n === null ? "" : String(round2(n)).replace(".", ","));

type Packed = Pick<StockItemDto, "unit" | "packName" | "packSize">;

export const amount = (n: number, unit: string) => `${formatNumber(n)} ${unit}`;

/** Tam koliye denk geliyorsa "3 koli (36 lt)", gelmiyorsa "40 lt". */
export function packed(n: number, item: Packed): string {
  if (!item.packName || !item.packSize || n <= 0) return amount(n, item.unit);
  const packs = round2(n / item.packSize);
  return Number.isInteger(packs) && round2(packs * item.packSize) === round2(n)
    ? `${formatNumber(packs)} ${item.packName} (${amount(n, item.unit)})`
    : amount(n, item.unit);
}

/** Sipariş kutusunun birimi: koliyle alınan ürün koli, diğerleri kendi birimiyle yazılır. */
export const orderUnit = (item: Packed) => (item.packName && item.packSize ? { name: item.packName, size: item.packSize } : { name: item.unit, size: 1 });
export const toUnits = (typed: number, item: Packed) => round2(typed * orderUnit(item).size);
/** Koliye tam bölünmeyen miktar yuvarlanıp değişmesin diye kendi birimiyle yazılır. */
export function inOrderUnit(quantity: number, item: Packed): Packed {
  const { size } = orderUnit(item);
  return toUnits(round2(quantity / size), item) === round2(quantity) ? item : { unit: item.unit, packName: null, packSize: null };
}

export const needsOrder = (i: StockItemDto) => i.state === StockState.Low || i.state === StockState.Out || i.reportedOut;

/** Şimdi sipariş isteyenler, tedarikçisine göre. Siparişi yolda olan ürün için yapılacak iş yoktur. */
export function toOrder(items: StockItemDto[], suppliers: SupplierDto[]): { supplier: SupplierDto | null; items: StockItemDto[] }[] {
  const waiting = items.filter((i) => needsOrder(i) && i.onOrder === 0);
  return [...suppliers, null]
    .map((supplier) => ({ supplier, items: waiting.filter((i) => i.supplierId === (supplier?.id ?? null)) }))
    .filter((g) => g.items.length > 0);
}

export const NO_GROUP = "Yeri yazılmamış";

/** Depo yerlerine göre; yeri yazılmamış olanlar sonda. */
export function byGroup(items: StockItemDto[]): { name: string; items: StockItemDto[] }[] {
  const groups = new Map<string, StockItemDto[]>();
  for (const i of items) groups.set(i.group ?? "", [...(groups.get(i.group ?? "") ?? []), i]);
  return [...groups]
    .sort(([a], [b]) => (a === "" ? 1 : b === "" ? -1 : a.localeCompare(b, "tr")))
    .map(([name, list]) => ({ name: name || NO_GROUP, items: list }));
}

// 0. bit Pazartesi.
export const WEEKDAYS = ["Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi", "Pazar"];
export const WEEKDAYS_SHORT = ["Pzt", "Sal", "Çar", "Per", "Cum", "Cmt", "Paz"];

export function deliveryText(days: number): string | null {
  if (days === 0) return null;
  if (days === 127) return "Her gün";
  return WEEKDAYS_SHORT.filter((_, i) => days & (1 << i)).join(", ");
}

/** Yarından başlayarak ilk teslimat günü; günü belli olmayan firmada null. */
export function nextDelivery(days: number, today: string): string | null {
  for (let n = 1; n <= 7; n++) {
    const day = addDaysIso(today, n);
    if (days & (1 << ((new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7))) return day;
  }
  return null;
}

export const isWaiting = (o: Pick<StockOrderDto, "status">) => o.status === StockOrderStatus.Sent || o.status === StockOrderStatus.Partial;
export const leftOf = (l: StockOrderLineDto) => Math.max(0, round2(l.quantity - l.received));

/** Beklenen güne göre: "Bugün bekleniyor", "2 gün gecikti". Günü yazılmamışsa null. */
export function expectedText(expectedOn: string | null, today: string): { text: string; late: boolean } | null {
  if (!expectedOn) return null;
  const days = Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${expectedOn}T00:00:00Z`)) / 86_400_000);
  if (days > 0) return { text: `${days} gün gecikti`, late: true };
  if (days === 0) return { text: "Bugün bekleniyor", late: false };
  if (days === -1) return { text: "Yarın bekleniyor", late: false };
  return { text: `${formatDayLong(expectedOn)} bekleniyor`, late: false };
}

/** Tedarikçiye gidecek metin. Shiftle göndermez; kişi kopyalar ya da WhatsApp'ta açar. */
export function orderText(order: Pick<StockOrderDto, "expectedOn" | "note"> & { lines: (Packed & { name: string; quantity: number })[] }, branch: string): string {
  return [
    `Merhaba, ${branch} için siparişimiz:`,
    "",
    ...order.lines.map((l) => `- ${l.name}: ${packed(l.quantity, l)}`),
    ...(order.expectedOn || order.note ? [""] : []),
    ...(order.expectedOn ? [`Teslimat: ${formatDayLong(order.expectedOn)}`] : []),
    ...(order.note ? [`Not: ${order.note}`] : []),
  ].join("\n");
}

/** Seviye çubuğu: dolu kısım ve uyarı çizgisinin yeri (yüzde). Ölçeği olmayan üründe null. */
export function level(i: Pick<StockItemDto, "onHand" | "minLevel" | "parLevel">): { fill: number; mark: number | null } | null {
  const top = Math.max(i.parLevel, i.minLevel * 2);
  if (top === 0 || i.onHand === null) return null;
  return { fill: Math.min(100, (i.onHand / top) * 100), mark: i.minLevel > 0 ? (i.minLevel / top) * 100 : null };
}
