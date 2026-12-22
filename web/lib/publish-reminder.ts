import { addDaysIso, dayDeltaDays, mondayOf } from "./date";
import { ShiftStatus, type ShiftDto } from "./types";

/** Hatırlatma süresine giren haftaların pazartesileri (days = hafta başlamadan kaç gün önce; 0 = kapalı). */
export function weeksToRemind(todayIso: string, days: number): string[] {
  const monday = mondayOf(new Date(`${todayIso}T00:00:00.000Z`));
  return [7, 14].map((n) => addDaysIso(monday, n)).filter((week) => dayDeltaDays(todayIso, week) <= days);
}

/** Hiç vardiyası yayınlanmamış ilk hafta. */
export function firstUnpublishedWeek(weeks: string[], shifts: ShiftDto[]): { weekStart: string; drafts: number } | null {
  for (const weekStart of weeks) {
    const end = addDaysIso(weekStart, 7);
    const inWeek = shifts.filter((s) => s.startTime.slice(0, 10) >= weekStart && s.startTime.slice(0, 10) < end);
    if (inWeek.every((s) => s.status === ShiftStatus.Draft)) return { weekStart, drafts: inWeek.length };
  }
  return null;
}
