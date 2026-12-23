import { mondayOf } from "@/lib/date";
import type { MyHoursDto, MyPayDto, TimeClockDto } from "@/lib/types";

/** Adresteki ay geçerliyse o, değilse (bozuk ya da gelecekteki) içinde bulunulan ay. */
export const pickMonth = (asked: string | undefined, today: string): string =>
  asked && /^20\d{2}-(0[1-9]|1[0-2])$/.test(asked) && asked <= today.slice(0, 7) ? asked : today.slice(0, 7);

/** "2026-01", -1 → "2025-12" */
export function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1 + delta, 1)).toISOString().slice(0, 7);
}

/** Haftalar yeniden eskiye; her haftanın altında o ayki tamamlanmış kayıtları. */
export function weeksWithDays(weeks: MyHoursDto["weeks"], records: TimeClockDto[]) {
  const done = records.filter((r) => r.checkOutTime);
  return weeks
    .map((w) => ({
      ...w,
      days: done
        .filter((r) => mondayOf(new Date(`${r.checkInTime.slice(0, 10)}T00:00:00Z`)) === w.weekStart)
        .sort((a, b) => b.checkInTime.localeCompare(a.checkInTime)),
    }))
    .sort((a, b) => b.weekStart.localeCompare(a.weekStart));
}

/** Kazancın kalemleri; sıfır olanlar gösterilmez. */
export function payLines(pay: MyPayDto): { label: string; amount: number }[] {
  return [
    { label: "Normal saatler", amount: pay.normal },
    { label: "Fazla mesai", amount: pay.overtime },
    { label: "Gece farkı", amount: pay.night },
    { label: "Hafta sonu farkı", amount: pay.weekend },
    { label: "Resmi tatil farkı", amount: pay.holiday },
  ].filter((l) => l.amount > 0);
}
