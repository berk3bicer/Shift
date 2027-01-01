import { byWeekday, DAY_LABELS, describeUnavailability, formatHoursOff, unavailabilityFor } from "./availability";
import { addDaysIso, dayDeltaDays, formatTime, shiftDay, shiftIsoByDays } from "./date";
import { hasLeft } from "./roles";
import { RoleType, TimeOffStatus, type AvailabilityDto, type PositionDto, type ShiftDto, type StaffDto, type TimeOffRequestDto } from "./types";

// Haftalık çizelgenin kişi × gün tablosu: görev grupları, kişi satırları, açık vardiyalar.
// Çizimden ayrı durur; bilgisayardaki tablo da telefondaki gün listesi de bunu okur.

export interface GridRow {
  userId: string;
  name: string;
  hours: number; // haftanın ücrete esas saati
  byDay: Record<string, ShiftDto[]>;
}

export interface GridGroup {
  id: string;
  name: string;
  color: string | null;
  rows: GridRow[];
}

export interface ScheduleGrid {
  groups: GridGroup[];
  open: Record<string, ShiftDto[]>;
}

export const NO_POSITION = "gorevsiz";

/** Tabloda satır alabilecek kişi. Yönetici de personel de aynı yerleştirmeyi kullanır. */
export interface GridPerson {
  id: string;
  fullName: string;
  positionId: string | null;
  /** Bu şubenin ekibi: vardiyası olmasa da satırı çıkar. */
  resident: boolean;
}

/** Yöneticinin ekip listesinden satır alacaklar (personele giden liste sunucuda aynı kuralla süzülür: TeamScheduleQuery). */
export function gridPeople(staff: StaffDto[], branchId: string): GridPerson[] {
  return staff.map((m) => ({
    id: m.id,
    fullName: m.fullName,
    positionId: m.positionId,
    resident:
      !m.allBranches && !m.roles.includes(RoleType.Trainer) && // gezici: yalnız vardiyası olan şubede satırı çıkar
      !hasLeft(m) && (m.branchIds.length === 0 || m.branchIds.includes(branchId)) &&
      // Görevi seçilmemiş personel unutulmasın; görevi olmayan sahip ve yönetici vardiya almaz.
      (m.positionId !== null || m.roles.includes(RoleType.Staff)),
  }));
}

const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, "tr");

/**
 * Satır alan kişiler: bu şubenin görevli ekibi ve bu hafta burada vardiyası olan herkes
 * (ayrılmış ya da başka şubeden gelmiş olsa da vardiyası görünür kalır).
 * Kişi kendi görevinin altında durur; başka görevde çalıştığı günü kartın rengi ve notu anlatır.
 */
export function buildScheduleGrid({ shifts, people, positions, days, hours }: {
  shifts: ShiftDto[];
  people: GridPerson[];
  positions: Pick<PositionDto, "id" | "name" | "colorCode">[];
  days: string[];
  /** Vardiya başına ücrete esas saat; verilmezse satır toplamı 0 kalır. */
  hours?: Map<string, number>;
}): ScheduleGrid {
  const perDay = <T,>(make: () => T) => Object.fromEntries(days.map((d) => [d, make()])) as Record<string, T>;
  const open = perDay<ShiftDto[]>(() => []);
  const groups = new Map<string, GridGroup>();
  const rows = new Map<string, GridRow>();

  const groupOf = (id: string, name: string, color: string | null) => {
    if (!groups.has(id)) groups.set(id, { id, name, color, rows: [] });
    return groups.get(id)!;
  };
  const rowOf = (userId: string, name: string, group: GridGroup) => {
    if (!rows.has(userId)) {
      const row = { userId, name, hours: 0, byDay: perDay<ShiftDto[]>(() => []) };
      rows.set(userId, row);
      group.rows.push(row);
    }
    return rows.get(userId)!;
  };

  for (const p of positions) groupOf(p.id, p.name, p.colorCode); // sıra görev listesinin sırası
  const members = new Map(people.map((m) => [m.id, m]));
  const homeOf = (m: GridPerson | undefined) => (m?.positionId ? groups.get(m.positionId) : undefined);

  for (const m of people) {
    if (m.resident) rowOf(m.id, m.fullName, homeOf(m) ?? groupOf(NO_POSITION, "Pozisyonu seçilmemiş", null));
  }

  for (const s of [...shifts].sort((a, b) => a.startTime.localeCompare(b.startTime))) {
    const day = shiftDay(s.startTime);
    if (!(day in open)) continue;
    if (!s.userId) {
      open[day].push(s);
      continue;
    }
    const member = members.get(s.userId);
    const row = rowOf(s.userId, member?.fullName ?? s.userFullName ?? "İsimsiz", homeOf(member) ?? groupOf(s.positionId, s.positionName, s.positionColor));
    row.byDay[day].push(s);
    row.hours += hours?.get(s.id) ?? 0;
  }

  const seen = [...groups.values()].filter((g) => g.rows.length > 0);
  for (const g of seen) g.rows.sort(byName);
  return {
    groups: [...seen.filter((g) => g.id !== NO_POSITION), ...seen.filter((g) => g.id === NO_POSITION)],
    open,
  };
}

export const onLeave = (timeOff: TimeOffRequestDto[], userId: string, dayIso: string) =>
  timeOff.some((t) => t.userId === userId && t.status === TimeOffStatus.Approved && t.startDate.slice(0, 10) <= dayIso && t.endDate.slice(0, 10) >= dayIso);

type BusyShift = Pick<ShiftDto, "userId" | "startTime" | "endTime">;

/** Kişinin o gün bu saatlerle çakışan vardiyası. Bitiş küçükse ertesi gün biter. */
export function clashingShift(shifts: BusyShift[], userId: string, day: string, start: string, end: string) {
  const from = `${day}T${start}`;
  const to = `${end < start ? addDaysIso(day, 1) : day}T${end}`;
  return shifts.find((s) => s.userId === userId && s.startTime.slice(0, 16) < to && s.endTime.slice(0, 16) > from);
}

/** Yeni vardiyada seçili günlerin uyarıları: çakışan gün atlanır (tek günse eklenemez), izin ve müsaitlik yalnız bilgidir. */
export function newShiftDayNotes({ userId, days, start, end, shifts, availabilities, timeOff }: {
  userId: string;
  days: string[];
  start: string; // "HH:mm"
  end: string;
  shifts: BusyShift[];
  availabilities: AvailabilityDto[];
  timeOff: TimeOffRequestDto[];
}): string[] {
  if (!userId || !start || !end || start === end) return [];
  return days.flatMap((day) => {
    const name = DAY_LABELS[new Date(`${day}T00:00:00Z`).getUTCDay()];
    const clash = clashingShift(shifts, userId, day, start, end);
    if (clash) {
      const what = `${name} ${formatTime(clash.startTime)}–${formatTime(clash.endTime)} vardiyası var`;
      return [days.length > 1 ? `${what}, o gün atlanır.` : `${what}, aynı saate ikincisi eklenemez.`];
    }
    return [
      ...(onLeave(timeOff, userId, day) ? [`${name} izinli.`] : []),
      ...unavailabilityFor(availabilities, userId, day, start, end).map((a) => `${name} müsait değil: ${describeUnavailability(a)}.`),
    ];
  });
}

/** Kişinin o günkü engeli: hücreye sığan kısa hali ve saatli tam hali. Vardiya verilirse yalnız onunla çakışan engel döner. */
export function dayOffLabel(timeOff: TimeOffRequestDto[], availabilities: AvailabilityDto[], userId: string, dayIso: string, shift?: ShiftDto): { short: string; full: string } | null {
  if (onLeave(timeOff, userId, dayIso)) return { short: "İzinli", full: "O gün izinli" };
  const weekday = new Date(`${dayIso}T00:00:00Z`).getUTCDay();
  const off = shift
    ? unavailabilityFor(availabilities, userId, dayIso, formatTime(shift.startTime), formatTime(shift.endTime))
    : availabilities.filter((a) => a.userId === userId && a.dayOfWeek === weekday).sort(byWeekday);
  if (off.length === 0) return null;
  const hoursOff = off.map(formatHoursOff);
  if (hoursOff.includes("Tüm gün")) return { short: "Müsait değil", full: "O gün müsait değil" };
  return { short: "Kısmen müsait", full: `${hoursOff.join(", ")} müsait değil` };
}

/** Vardiya bu kişiye ve bu güne konursa ne olur? Başka birine geçen vardiya o kişinin görevini alır. Yalnız saat çakışması durdurur, gerisi bilgidir (sunucudaki ShiftRuleChecker ile aynı). */
export function checkPlacement({ shift, userId, dayIso, copy = false, shifts, staff, positions, availabilities, timeOff }: {
  shift: ShiftDto;
  userId: string | null;
  dayIso: string;
  copy?: boolean;
  shifts: ShiftDto[];
  staff: StaffDto[];
  positions: Pick<PositionDto, "id" | "name" | "colorCode">[];
  availabilities: AvailabilityDto[];
  timeOff: TimeOffRequestDto[];
}): Pick<ShiftDto, "startTime" | "endTime" | "positionId" | "positionName" | "positionColor"> & { blocked: boolean; note: string | null } {
  const delta = dayDeltaDays(shiftDay(shift.startTime), dayIso);
  const startTime = shiftIsoByDays(shift.startTime, delta);
  const endTime = shiftIsoByDays(shift.endTime, delta);
  const home = userId !== shift.userId ? staff.find((m) => m.id === userId)?.positionId : null;
  const own = positions.find((p) => p.id === home);
  const position = own
    ? { positionId: own.id, positionName: own.name, positionColor: own.colorCode }
    : { positionId: shift.positionId, positionName: shift.positionName, positionColor: shift.positionColor };
  const result = (note: string | null, blocked = false) => ({ startTime, endTime, ...position, blocked, note });
  if (!userId) return result(null);

  const minute = (iso: string) => iso.slice(0, 16);
  const clash = shifts.some(
    (s) => s.userId === userId && (copy || s.id !== shift.id) && minute(s.startTime) < minute(endTime) && minute(s.endTime) > minute(startTime),
  );
  if (clash) return result("Bu saatte zaten vardiyası var", true);
  if (onLeave(timeOff, userId, dayIso)) return result("O gün izinli");
  const busy = unavailabilityFor(availabilities, userId, dayIso, formatTime(startTime), formatTime(endTime));
  if (busy.length > 0) return result(`${formatHoursOff(busy[0])} müsait değil`);
  return result(position.positionId !== shift.positionId ? `${position.positionName} vardiyası olacak` : null);
}
