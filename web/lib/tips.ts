import { parseAmount } from "@/lib/checklist";
import type { TipPersonDto } from "@/lib/types";

/**
 * Saat × puan oranında pay; toplamı kuruşu kuruşuna havuz eder. Kaydı sunucu hesaplar
 * (TipRules.Split); bu, yazarken görünen önizlemedir ve aynı yöntemi kullanır:
 * tutar tam lira ise paylar da tam lira, artan birimler en büyük kalana gider.
 * BigInt: kuruş × ağırlık çarpımı sayının güvenli sınırını aşabilir.
 */
export function splitTips(amount: number, people: { hours: number; points: number }[]): number[] {
  const weights = people.map((p) => BigInt(Math.round(p.hours * 100)) * BigInt(Math.round(p.points * 100)));
  const total = weights.reduce((a, b) => a + b, BigInt(0));
  if (total === BigInt(0) || !(amount > 0)) return people.map(() => 0);
  const cents = Math.round(amount * 100);
  const unit = cents % 100 === 0 ? 100 : 1;
  const units = BigInt(cents / unit);
  const parts = weights.map((w, i) => ({ i, share: Number((units * w) / total), rest: (units * w) % total }));
  const left = Number(units) - parts.reduce((a, p) => a + p.share, 0);
  for (const p of [...parts].sort((a, b) => (a.rest === b.rest ? a.i - b.i : a.rest > b.rest ? -1 : 1)).slice(0, left)) p.share++;
  return parts.map((p) => (p.share * unit) / 100);
}

/** "1.250,50", "7,5", "7.5" → sayı; boş, geçersiz ya da eksi → null */
export function parseShare(text: string): number | null {
  const n = parseAmount(text);
  return n !== null && n >= 0 ? n : null;
}

/** 7.5 → "7,5" (kutuda düzenlenen değer) */
export const amountText = (n: number) => String(n).replace(".", ",");

/** Ekrandaki satır puantajdan ya da pozisyon puanından farklı mı. */
export const isAdjusted = (p: TipPersonDto, now: { hours: number | null; points: number | null }) =>
  now.hours !== p.hours || now.points !== p.points;
