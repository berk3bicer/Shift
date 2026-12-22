import type { PositionDto, ShiftDto, StaffDto } from "./types";

// Haftalık işçilik maliyeti TAHMİNİ: planlanan vardiya saati × kişinin özel ücreti (varsa), yoksa vardiya pozisyonunun saat ücreti.
// Haftalık eşiği aşan saatlere fazla mesai primi (çarpan − 1) eklenir. Gece / hafta sonu / tatil
// primi hariçtir (bordro kapanışı bunları ekler). Ücreti tanımsız pozisyonların saatleri
// ayrıca sayılır: sessizce 0 TL sayılmaz.
export interface LaborCost {
  total: number;
  hoursPaid: number; // ücreti bilinen saat (kişi ya da pozisyon ücreti)
  hoursUnrated: number; // ücreti tanımsız saat
  overtimeHours: number;
  byPosition: { positionId: string; name: string; hours: number; cost: number; rate: number | null }[];
}

export interface OvertimeRules {
  thresholdHours: number;
  multiplier: number;
  breakAfterHours: number; // 0 → otomatik mola kapalı
  breakMinutes: number;
}

const hoursOf = (s: ShiftDto) => Math.max(0, (Date.parse(s.endTime) - Date.parse(s.startTime)) / 3_600_000);

/**
 * Vardiya → ücrete esas saat. Otomatik mola bordrodaki gibi (PaidTime.DailyBreaks) kişi ve gün
 * başına bir kez, günün en uzun vardiyasından başlayarak düşülür. Açık vardiya tek başına sayılır.
 */
export function paidHours(shifts: ShiftDto[], rules: Pick<OvertimeRules, "breakAfterHours" | "breakMinutes">): Map<string, number> {
  const result = new Map(shifts.map((s) => [s.id, hoursOf(s)]));
  if (rules.breakAfterHours <= 0 || rules.breakMinutes <= 0) return result;
  const days = new Map<string, ShiftDto[]>();
  for (const s of shifts) {
    const key = s.userId ? `${s.userId}|${s.startTime.slice(0, 10)}` : s.id;
    days.set(key, [...(days.get(key) ?? []), s]);
  }
  for (const day of days.values()) {
    if (day.reduce((sum, s) => sum + hoursOf(s), 0) <= rules.breakAfterHours) continue;
    let left = rules.breakMinutes / 60;
    for (const s of [...day].sort((a, b) => hoursOf(b) - hoursOf(a))) {
      const take = Math.min(left, hoursOf(s));
      result.set(s.id, hoursOf(s) - take);
      left -= take;
      if (left <= 0) break;
    }
  }
  return result;
}

export function estimateLaborCost(
  shifts: ShiftDto[],
  positions: PositionDto[],
  overtime: OvertimeRules,
  staff: StaffDto[] = [],
): LaborCost {
  const rateOf = new Map(positions.map((p) => [p.id, p.hourlyRate]));
  const overrideOf = new Map(staff.map((m) => [m.id, m.hourlyRateOverride]));
  const paid = paidHours(shifts, overtime);
  const byPos = new Map<string, { name: string; hours: number; cost: number; rate: number | null }>();
  const perPerson = new Map<string, { hours: number; cost: number }>();
  let hoursPaid = 0;
  let hoursUnrated = 0;
  let total = 0;

  for (const s of shifts) {
    const h = paid.get(s.id) ?? 0;
    const posRate = rateOf.get(s.positionId) ?? null;
    const rate = (s.userId ? overrideOf.get(s.userId) : null) ?? posRate;
    const row = byPos.get(s.positionId) ?? { name: s.positionName, hours: 0, cost: 0, rate: posRate };
    row.hours += h;
    if (rate == null) {
      hoursUnrated += h;
    } else {
      hoursPaid += h;
      row.cost += h * rate;
      total += h * rate;
      if (s.userId) {
        const p = perPerson.get(s.userId) ?? { hours: 0, cost: 0 };
        p.hours += h;
        p.cost += h * rate;
        perPerson.set(s.userId, p);
      }
    }
    byPos.set(s.positionId, row);
  }

  let overtimeHours = 0;
  for (const p of perPerson.values()) {
    const ot = Math.max(0, p.hours - overtime.thresholdHours);
    if (ot > 0) {
      overtimeHours += ot;
      total += ot * (p.cost / p.hours) * (overtime.multiplier - 1);
    }
  }

  return {
    total,
    hoursPaid,
    hoursUnrated,
    overtimeHours,
    byPosition: [...byPos.entries()]
      .map(([positionId, v]) => ({ positionId, ...v }))
      .sort((a, b) => b.cost - a.cost || b.hours - a.hours),
  };
}
