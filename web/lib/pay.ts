// Ay sonu parasının görünüm mantığı. Hesap sunucudadır; burada yalnız satırlar dizilir ve kapanmamış
// ayda "ödenecek" toplanır. Toplama her zaman tam sayı kuruşla yapılır.
import { formatHours, formatMoney } from "./format";
import { shiftMonth } from "./hours";
import { PayKind, PayStatus } from "./types";

export const toKurus = (amount: number) => Math.round(amount * 100);

/** "₺500" · "₺333,34" */
export const moneyShort = (amount: number) => formatMoney(amount).replace(/,00$/, "");

type Item = { kind: number; amount: number; status: number };

const activeKurus = (items: Item[]) =>
  items
    .filter((i) => i.status === PayStatus.Active)
    .reduce(
      (sum, i) => (i.kind === PayKind.Bonus ? { ...sum, plus: sum.plus + toKurus(i.amount) } : { ...sum, minus: sum.minus + toKurus(i.amount) }),
      { plus: 0, minus: 0 },
    );

/** Geçerli kalemlerin artısı (ek ödeme) ve eksisi (avans + kesinti). */
export function itemsNet(items: Item[]): { plus: number; minus: number } {
  const { plus, minus } = activeKurus(items);
  return { plus: plus / 100, minus: minus / 100 };
}

/** Ödenecek = brüt + ek ödeme − avans − kesinti. Brüt yoksa (ücret girilmemiş) hesaplanmaz. */
export function payable(gross: number | null | undefined, items: Item[]): number | null {
  if (gross === null || gross === undefined) return null;
  const { plus, minus } = activeKurus(items);
  return (toKurus(gross) + plus - minus) / 100;
}

/** "+₺500" · "−₺1.500". Eksi sonuç da aynı işaretle yazılır. */
export const signed = (amount: number) => `${amount < 0 ? "−" : "+"}${moneyShort(Math.abs(amount))}`;
export const signedItem = (kind: number, amount: number) => signed(kind === PayKind.Bonus ? amount : -amount);

/** Sunucudaki PayItemRules.Split ile aynı: eşit taksit, artan kuruş ilk taksite. Bölünemiyorsa boş. */
export function splitParts(amount: number, parts: number): number[] {
  const total = toKurus(amount);
  const each = Math.floor(total / parts);
  if (each <= 0) return [];
  return Array.from({ length: parts }, (_, i) => (i === 0 ? total - each * (parts - 1) : each) / 100);
}

/** "2027-01" → "Ocak"; yıl içinde bulunulan yıldan farklıysa "Ocak 2028". */
export function monthName(month: string, currentYear?: string): string {
  const [y, m] = month.split("-").map(Number);
  const year = currentYear && String(y) !== currentYear ? ({ year: "numeric" } as const) : {};
  return new Intl.DateTimeFormat("tr-TR", { timeZone: "UTC", month: "long", ...year }).format(new Date(Date.UTC(y, m - 1, 1)));
}

/** "Aralık ₺500, Ocak ₺500, Şubat ₺500" */
export function partsPreview(amount: number, month: string, parts: number): string {
  return splitParts(amount, parts)
    .map((a, i) => `${monthName(shiftMonth(month, i), month.slice(0, 4))} ${moneyShort(a)}`)
    .join(", ");
}

/** "1500", "1.500", "1.500,50", "1500.5" → sayı; sıfır, eksi, bozuk ya da 1.000.000 üstü → null. */
export function parseMoney(text: string): number | null {
  const t = text.replace(/[\s₺]/g, "");
  // Üçlü gruplu nokta binliktir, onun dışında nokta da virgül gibi ondalıktır.
  const normal = /^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(t) ? t.replace(/\./g, "").replace(",", ".") : /^\d+([.,]\d{1,2})?$/.test(t) ? t.replace(",", ".") : null;
  if (normal === null) return null;
  const n = Number(normal);
  return n > 0 && n <= 1_000_000 ? n : null;
}

/** hours ve rate kâğıttaki "Saat" ve "Birim ücret" sütunları; primlerde yoktur. */
export type SlipLine = { label: string; detail: string | null; amount: number | null; hours?: number; rate?: number | null };

export type SlipHours = {
  normalHours: number;
  overtimeHours: number;
  rate: number | null;
  multiplier: number | null;
};

/** Brütün içindeki paralar. Normal çalışma brütten geri bulunur ki satırların toplamı brütü tutsun. */
export function grossParts(
  h: SlipHours,
  premiums: { night?: number | null; weekend?: number | null; holiday?: number | null },
  gross: number,
) {
  const overtime = h.rate === null ? 0 : Math.round(h.overtimeHours * h.rate * (h.multiplier ?? 1) * 100 + 1e-6) / 100;
  const night = premiums.night ?? 0;
  const weekend = premiums.weekend ?? 0;
  const holiday = premiums.holiday ?? 0;
  const normal = (toKurus(gross) - toKurus(overtime) - toKurus(night) - toKurus(weekend) - toKurus(holiday)) / 100;
  return { normal, overtime, night, weekend, holiday };
}

/** Pusulanın brüte kadar olan satırları. parts yoksa (ücret yok ya da gizli) yalnız saat yazar. */
export function slipLines(h: SlipHours, parts: ReturnType<typeof grossParts> | null): SlipLine[] {
  const rate = parts ? h.rate : null;
  const times = (hours: number, hourly: number | null) => (hourly === null ? formatHours(hours) : `${formatHours(hours)} × ${formatMoney(hourly)}`);
  const lines: SlipLine[] = [{ label: "Normal çalışma", detail: times(h.normalHours, rate), amount: parts?.normal ?? null, hours: h.normalHours, rate }];
  if (h.overtimeHours > 0) {
    const extra = rate === null ? null : Math.round(rate * (h.multiplier ?? 1) * 100) / 100;
    lines.push({ label: "Fazla mesai", detail: times(h.overtimeHours, extra), amount: parts?.overtime ?? null, hours: h.overtimeHours, rate: extra });
  }
  if (parts) {
    for (const [label, amount] of [["Gece", parts.night], ["Hafta sonu", parts.weekend], ["Resmi tatil", parts.holiday]] as const)
      if (amount > 0) lines.push({ label, detail: null, amount });
  }
  return lines;
}
