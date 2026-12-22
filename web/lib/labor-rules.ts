import type { ScheduleIssueDto } from "./types";

// Kural numaraları backend LaborRule enum'u ile aynı.
export const LABOR_RULE_LABEL: Record<number, string> = {
  1: "Günlük 11 saat",
  2: "Gece 7,5 saat",
  3: "11 saat dinlenme",
  4: "Hafta tatili",
  5: "Yıllık 270 saat",
  6: "Fazla mesai",
};

export const needsReason = (i: ScheduleIssueDto) => i.needsReason && !i.reason;
export const issueKey = (i: ScheduleIssueDto) => `${i.userId}-${i.rule}-${i.period}`;

/** Vardiya süresi (dakika). Bitiş başlangıçtan küçükse ertesi gün biter; eşitse 0. */
export function shiftMinutes(start: string, end: string): number {
  const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
  const diff = toMin(end) - toMin(start);
  return diff < 0 ? diff + 24 * 60 : diff;
}

/** İş Kanunu md. 68 en az ara dinlenmesi (dakika). Sunucudaki LaborRules.MinBreakMinutes ile aynı. */
export function minBreakMinutes(presence: number): number {
  if (!(presence > 0)) return 0;
  if (presence <= 4 * 60 + 15) return 15;
  if (presence <= 7.5 * 60 + 30) return 30;
  return 60;
}
