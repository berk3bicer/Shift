import { minuteOfDay } from "./day-timeline";
import { shiftDay } from "./date";
import type { ShiftDto } from "./types";

// Telefondaki gün görünümünün saat ekseni. Haftanın bütün günleri aynı ekseni kullanır:
// günden güne geçerken aynı saat hep aynı yerde durur.

export interface DayAxis {
  from: number; // dakika
  to: number;
  ticks: number[];
}

const MIN_SPAN = 12 * 60;

export function weekAxis(shifts: Pick<ShiftDto, "startTime" | "endTime">[]): DayAxis {
  const starts = shifts.map((s) => minuteOfDay(s.startTime, shiftDay(s.startTime)));
  const ends = shifts.map((s) => minuteOfDay(s.endTime, shiftDay(s.startTime)));
  const from = Math.floor(Math.min(...starts, 9 * 60) / 60) * 60;
  const to = Math.max(Math.ceil(Math.max(...ends, 18 * 60) / 60) * 60, from + MIN_SPAN);
  const step = to - from > 15 * 60 ? 4 : 3;
  // İlk ve son etiket kenara yapışmasın diye tam bölünen saatlerden seçilir.
  const first = Math.ceil((from + 45) / (step * 60)) * step * 60;
  const ticks: number[] = [];
  for (let m = first; m <= to - 45; m += step * 60) ticks.push(m);
  return { from, to, ticks };
}

/** Vardiyanın eksendeki yeri ve boyu, yüzde. */
export function placeOnAxis(shift: Pick<ShiftDto, "startTime" | "endTime">, { from, to }: DayAxis): { left: number; width: number } {
  const day = shiftDay(shift.startTime);
  const start = minuteOfDay(shift.startTime, day);
  const end = minuteOfDay(shift.endTime, day);
  const pct = (m: number) => ((Math.min(Math.max(m, from), to) - from) / (to - from)) * 100;
  return { left: pct(start), width: pct(end) - pct(start) };
}
