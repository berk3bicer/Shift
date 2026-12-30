import { addDaysIso, dayDeltaDays, mondayOf } from "./date";
import { isPending } from "./roles";
import { ShiftStatus, type ShiftDto, type StaffDto } from "./types";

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

/** Yayınlanan vardiyası olup hesabı açılmamış kişiler bildirim alamaz; yöneticiye adları söylenir. */
export function unreachedNote(published: ShiftDto[], staff: StaffDto[]): string | null {
  const scheduled = new Set(published.map((s) => s.userId));
  const names = staff.filter((m) => scheduled.has(m.id) && isPending(m)).map((m) => m.fullName).sort((a, b) => a.localeCompare(b, "tr"));
  if (names.length === 0) return null;
  const rest = names.length - 3;
  return `Hesabı olmayanlara sen haber ver: ${names.slice(0, 3).join(", ")}${rest > 0 ? ` ve ${rest} kişi` : ""}.`;
}
