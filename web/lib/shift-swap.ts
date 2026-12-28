import { dayDeltaDays, formatTime, shiftDay } from "./date";
import { ShiftStatus, type MyPoolOfferDto, type ShiftTradeDto, type TradeShiftDto } from "./types";

// Havuz ve takas ekranlarının kuralları: hangi vardiya seçilebilir, neden seçilemez,
// güne göre gruplama, saat çakışması, takasta kimin neyi verdiği.

/** Takvim kartının çizebildiği en az alanlar: kendi vardiyan da arkadaşınınki de uyar. */
export interface WeekShift {
  id: string;
  startTime: string;
  endTime: string;
  positionName: string;
  positionColor: string | null;
  status?: ShiftStatus;
  notes?: string | null;
}

type Times = Pick<WeekShift, "startTime" | "endTime">;

/** now: İstanbul duvar saati "yyyy-mm-ddTHH:mm". */
export const hasStarted = (s: Times, now: string) => s.startTime.slice(0, 16) <= now;

export const hoursText = (s: Times) => `${formatTime(s.startTime)}–${formatTime(s.endTime)}`;

/** Vardiya havuza neden bırakılamaz; bırakılabiliyorsa null. */
export function giveBlockedReason(shift: WeekShift, offers: Pick<MyPoolOfferDto, "shiftId" | "awaitingApproval">[], now: string): string | null {
  if (hasStarted(shift, now)) return "Başlamış ya da bitmiş vardiya havuza bırakılamaz.";
  const offer = offers.find((o) => o.shiftId === shift.id);
  if (offer?.awaitingApproval) return "Bu vardiya için yönetici onayı bekleniyor.";
  if (offer || shift.status === ShiftStatus.UpForGrabs) return "Bu vardiya zaten havuzda.";
  if (shift.status === ShiftStatus.Filled) return "Havuzdan aldığın vardiya yeniden bırakılamaz, takas önerebilirsin.";
  if (shift.status !== ShiftStatus.Published) return "Bu vardiya henüz yayınlanmadı.";
  return null;
}

/** Vardiya takasa neden konamaz. Arkadaşın vardiyasında durum alanı gelmez, yalnız saate bakılır. */
export function tradeBlockedReason(shift: WeekShift, now: string): string | null {
  if (hasStarted(shift, now)) return "Başlamış ya da bitmiş vardiya takas edilemez.";
  if (shift.status === ShiftStatus.UpForGrabs) return "Bu vardiya havuzda. Takas için önce havuzdan geri çek.";
  if (shift.status === ShiftStatus.Draft) return "Bu vardiya henüz yayınlanmadı.";
  return null;
}

export function groupByDay<T extends Times>(list: T[]): { day: string; items: T[] }[] {
  const groups: { day: string; items: T[] }[] = [];
  for (const item of [...list].sort((a, b) => a.startTime.localeCompare(b.startTime))) {
    const day = shiftDay(item.startTime);
    const last = groups.at(-1);
    if (last?.day === day) last.items.push(item);
    else groups.push({ day, items: [item] });
  }
  return groups;
}

/** Alınacak vardiyanın kendi vardiyalarınla ilişkisi: saat çakışması ya da yalnız aynı gün. */
export function clashWith<T extends Times>(wanted: Times, mine: T[]): { overlaps: boolean; shift: T } | null {
  const minute = (iso: string) => iso.slice(0, 16);
  const overlap = mine.find((s) => minute(s.startTime) < minute(wanted.endTime) && minute(s.endTime) > minute(wanted.startTime));
  if (overlap) return { overlaps: true, shift: overlap };
  const sameDay = mine.find((s) => shiftDay(s.startTime) === shiftDay(wanted.startTime));
  return sameDay ? { overlaps: false, shift: sameDay } : null;
}

/** Bakan kişiye göre: ne verir, ne alır. Talebi açan requesterShifts'i verir, karşı taraf targetShifts'i. */
export function tradeSides(
  trade: Pick<ShiftTradeDto, "requesterUserId" | "requesterShifts" | "targetShifts">,
  myUserId: string,
): { give: TradeShiftDto[]; get: TradeShiftDto[] } {
  return trade.requesterUserId === myUserId
    ? { give: trade.requesterShifts, get: trade.targetShifts }
    : { give: trade.targetShifts, get: trade.requesterShifts };
}

/** Seçicide gösterilecek hafta sayısı: en az dört, daha ileri vardiya varsa o kadar. */
export function weekCount(shifts: Times[], monday: string): number {
  return Math.max(4, ...shifts.map((s) => Math.floor(dayDeltaDays(monday, shiftDay(s.startTime)) / 7) + 1));
}
