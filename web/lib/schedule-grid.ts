import { byWeekday, formatHoursOff, unavailabilityFor } from "./availability";
import { dayDeltaDays, formatTime, shiftDay, shiftIsoByDays } from "./date";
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

const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, "tr");

/**
 * Satır alan kişiler: bu şubenin görevli ekibi ve bu hafta burada vardiyası olan herkes
 * (ayrılmış ya da başka şubeden gelmiş olsa da vardiyası görünür kalır).
 * Kişi kendi görevinin altında durur; başka görevde çalıştığı günü kartın rengi ve notu anlatır.
 */
export function buildScheduleGrid({ shifts, staff, positions, days, branchId, hours }: {
  shifts: ShiftDto[];
  staff: StaffDto[];
  positions: PositionDto[];
  days: string[];
  branchId: string;
  hours: Map<string, number>;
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
  const members = new Map(staff.map((m) => [m.id, m]));
  const homeOf = (m: StaffDto | undefined) => (m?.positionId ? groups.get(m.positionId) : undefined);

  for (const m of staff) {
    if (m.allBranches || m.roles.includes(RoleType.Trainer)) continue; // gezici: yalnız vardiyası olan şubede satırı çıkar
    if (hasLeft(m) || (m.branchIds.length > 0 && !m.branchIds.includes(branchId))) continue;
    const home = homeOf(m);
    if (home) rowOf(m.id, m.fullName, home);
    // Görevi seçilmemiş personel unutulmasın; görevi olmayan sahip ve yönetici vardiya almaz.
    else if (m.roles.includes(RoleType.Staff)) rowOf(m.id, m.fullName, groupOf(NO_POSITION, "Görevi seçilmemiş", null));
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
    row.hours += hours.get(s.id) ?? 0;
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

/** Vardiya bu kişiye ve bu güne konursa ne olur? Yalnız saat çakışması durdurur, gerisi bilgidir (sunucudaki ShiftRuleChecker ile aynı). */
export function checkPlacement({ shift, userId, dayIso, copy = false, shifts, staff, availabilities, timeOff }: {
  shift: ShiftDto;
  userId: string | null;
  dayIso: string;
  copy?: boolean;
  shifts: ShiftDto[];
  staff: StaffDto[];
  availabilities: AvailabilityDto[];
  timeOff: TimeOffRequestDto[];
}): { startTime: string; endTime: string; blocked: boolean; note: string | null } {
  const delta = dayDeltaDays(shiftDay(shift.startTime), dayIso);
  const startTime = shiftIsoByDays(shift.startTime, delta);
  const endTime = shiftIsoByDays(shift.endTime, delta);
  const result = (note: string | null, blocked = false) => ({ startTime, endTime, blocked, note });
  if (!userId) return result(null);

  const minute = (iso: string) => iso.slice(0, 16);
  const clash = shifts.some(
    (s) => s.userId === userId && (copy || s.id !== shift.id) && minute(s.startTime) < minute(endTime) && minute(s.endTime) > minute(startTime),
  );
  if (clash) return result("Bu saatte zaten vardiyası var", true);
  if (onLeave(timeOff, userId, dayIso)) return result("O gün izinli");
  const busy = unavailabilityFor(availabilities, userId, dayIso, formatTime(startTime), formatTime(endTime));
  if (busy.length > 0) return result(`${formatHoursOff(busy[0])} müsait değil`);
  const own = staff.find((m) => m.id === userId)?.positionId;
  return result(own && own !== shift.positionId ? `${shift.positionName} olarak çalışacak` : null);
}
