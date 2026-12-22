import type { AvailabilityDto } from "./types";

/**
 * Kişinin vardiyayla kesişen "müsait değil" kayıtları (sunucudaki ShiftRuleChecker ile aynı kural).
 * Bitiş başlangıçtan küçük ya da eşitse vardiya gece yarısını aşar: ertesi günün kayıtlarına da bakılır.
 */
export function unavailabilityFor(
  list: AvailabilityDto[],
  userId: string,
  dayIso: string,
  start: string, // "HH:mm"
  end: string,
): AvailabilityDto[] {
  const weekday = new Date(`${dayIso.slice(0, 10)}T00:00:00Z`).getUTCDay();
  const parts =
    end > start
      ? [{ weekday, from: start, to: end }]
      : [
          { weekday, from: start, to: "24:00" },
          { weekday: (weekday + 1) % 7, from: "00:00", to: end },
        ];
  return list.filter(
    (a) =>
      a.userId === userId &&
      parts.some((p) => a.dayOfWeek === p.weekday && a.startTime.slice(0, 5) < p.to && a.endTime.slice(0, 5) > p.from),
  );
}

export function describeUnavailability(a: AvailabilityDto): string {
  return `${a.startTime.slice(0, 5)}–${a.endTime.slice(0, 5)}, ${a.reason?.trim() ? `not: ${a.reason.trim()}` : "not girilmemiş"}`;
}

export const DAY_LABELS = ["Pazar", "Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi"];
export const WEEK = [1, 2, 3, 4, 5, 6, 0]; // Pazartesiden başlar

type Slot = Pick<AvailabilityDto, "dayOfWeek" | "startTime" | "endTime">;

export const byWeekday = (a: Slot, b: Slot) =>
  WEEK.indexOf(a.dayOfWeek) - WEEK.indexOf(b.dayOfWeek) || a.startTime.localeCompare(b.startTime);

export function formatHoursOff(a: Slot): string {
  const from = a.startTime.slice(0, 5);
  const to = a.endTime.slice(0, 5);
  return from === "00:00" && to === "23:59" ? "Tüm gün" : `${from}–${to}`;
}
