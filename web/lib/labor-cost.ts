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

const hoursOf = (s: ShiftDto) => Math.max(0, (Date.parse(s.endTime) - Date.parse(s.startTime)) / 3_600_000);

export function estimateLaborCost(
  shifts: ShiftDto[],
  positions: PositionDto[],
  overtime: { thresholdHours: number; multiplier: number },
  staff: StaffDto[] = [],
): LaborCost {
  const rateOf = new Map(positions.map((p) => [p.id, p.hourlyRate]));
  const overrideOf = new Map(staff.map((m) => [m.id, m.hourlyRateOverride]));
  const byPos = new Map<string, { name: string; hours: number; cost: number; rate: number | null }>();
  const perPerson = new Map<string, { hours: number; cost: number }>();
  let hoursPaid = 0;
  let hoursUnrated = 0;
  let total = 0;

  for (const s of shifts) {
    const h = hoursOf(s);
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
