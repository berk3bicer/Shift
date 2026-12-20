import type { AvailabilityDto } from "./types";

/** Kişinin o gün ve saat aralığıyla kesişen "müsait değil" kayıtları (sunucudaki kuralla aynı). */
export function unavailabilityFor(
  list: AvailabilityDto[],
  userId: string,
  dayIso: string,
  start: string, // "HH:mm"
  end: string,
): AvailabilityDto[] {
  const weekday = new Date(`${dayIso.slice(0, 10)}T00:00:00Z`).getUTCDay();
  return list.filter(
    (a) => a.userId === userId && a.dayOfWeek === weekday && a.startTime.slice(0, 5) < end && a.endTime.slice(0, 5) > start,
  );
}

export function describeUnavailability(a: AvailabilityDto): string {
  return `${a.startTime.slice(0, 5)}–${a.endTime.slice(0, 5)}, ${a.reason?.trim() ? `not: ${a.reason.trim()}` : "not girilmemiş"}`;
}
