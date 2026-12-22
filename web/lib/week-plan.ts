// "İlk haftanı kur": açılış ve kapanış saatinden vardiya saatleri, ihtiyaçtan haftanın taslağı.

export type PlanShift = { label: string; start: string; end: string; startMinute: number; minutes: number };
export type PlanItem = { day: number; startTime: string; minutes: number; positionId: string; count: number };

const DAY = 24 * 60;
const toMinutes = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
const toText = (m: number) => `${String(Math.floor((m % DAY) / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const up30 = (m: number) => Math.ceil(m / 30) * 30;

const LABELS = [[], ["Gün boyu"], ["Açılış", "Kapanış"], ["Açılış", "Ara", "Kapanış"]];

/** 10 saate kadar tek, 20 saate kadar iki, üstünde üç vardiya; vardiyalar arasında devir payı kalır. */
export function planShifts(opens: string, closes: string): PlanShift[] {
  if (!/^\d\d:\d\d$/.test(opens) || !/^\d\d:\d\d$/.test(closes)) return [];
  const open = toMinutes(opens);
  let close = toMinutes(closes);
  if (close <= open) close += DAY; // gece yarısından sonra kapanan ya da 24 saat açık
  const span = close - open;
  if (span < 60) return [];
  const count = span <= 600 ? 1 : span <= 1200 ? 2 : 3;
  const minutes = count === 1 ? span : Math.max(480, up30(span / count));
  const last = close - minutes;
  return LABELS[count].map((label, i) => {
    const startMinute = i === 0 ? open : i === count - 1 ? last : up30((open + last) / 2);
    return { label, startMinute, minutes, start: toText(startMinute), end: toText(startMinute + minutes) };
  });
}

/** days: 0. bit Pazartesi. needs: pozisyon → her vardiya için kişi sayısı. */
export function planItems(days: number, shifts: PlanShift[], needs: Record<string, number[]>): PlanItem[] {
  const items: PlanItem[] = [];
  for (let day = 0; day < 7; day++) {
    if (!(days & (1 << day))) continue;
    shifts.forEach((s, i) => {
      for (const [positionId, counts] of Object.entries(needs)) {
        if (!counts[i]) continue;
        // Gece yarısından sonra başlayan vardiya ertesi günün vardiyasıdır.
        items.push({ day: (day + Math.floor(s.startMinute / DAY)) % 7, startTime: `${s.start}:00`, minutes: s.minutes, positionId, count: counts[i] });
      }
    });
  }
  return items;
}

export const planTotal = (items: PlanItem[]) => items.reduce((n, i) => n + i.count, 0);
