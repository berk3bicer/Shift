import { addDaysIso, mondayOf } from "./date";
import { hasLeft, isPending } from "./roles";
import { RoleType, type OvertimeSummaryDto, type PositionDto, type StaffDto } from "./types";

// Raporlar sayfasının verisi: bir ayın saatleri haftaya ve pozisyona göre. Saatler bordronun
// hesabından gelir (/api/overtime/summary); burada yalnız toplanır.

export interface Hours {
  total: number;
  overtime: number;
}

export interface ReportWeek extends Hours {
  start: string; // haftanın pazartesisi
  from: string; // ayın içinde kalan ilk ve son günü
  to: string;
}

export interface ReportPerson extends Hours {
  id: string;
  name: string;
  byWeek: Record<string, Hours>;
}

export interface ReportGroup {
  id: string;
  name: string;
  color: string | null;
  people: ReportPerson[]; // çok çalışandan aza
}

export interface HoursReport extends Hours {
  weeks: ReportWeek[];
  groups: ReportGroup[];
  missing: string[]; // çalışan ama bu ay hiç kaydı olmayanlar
}

const NONE: Hours = { total: 0, overtime: 0 };
const add = (a: Hours, b: Hours): Hours => ({ total: a.total + b.total, overtime: a.overtime + b.overtime });
const sum = (list: Hours[]) => list.reduce(add, NONE);

export function buildHoursReport({ summaries, staff, positions, from, to }: {
  summaries: OvertimeSummaryDto[];
  staff: StaffDto[];
  positions: PositionDto[];
  from: string;
  to: string;
}): HoursReport {
  const summaryOf = new Map(summaries.map((s) => [s.userId, s]));
  const groups: ReportGroup[] = positions.map((p) => ({ id: p.id, name: p.name, color: p.colorCode, people: [] }));
  const rest: ReportGroup = { id: "yok", name: "Pozisyonu yok", color: null, people: [] };
  const missing: string[] = [];

  for (const m of [...staff].sort((a, b) => a.fullName.localeCompare(b.fullName, "tr"))) {
    const s = summaryOf.get(m.id);
    if (!s || s.totalHours <= 0) {
      // E-postasız çalışan da sayılır; daveti süren yeni kişi henüz başlamamış olabilir.
      const works = (m.isActive && !hasLeft(m)) || (isPending(m) && !m.email);
      if (works && !m.roles.includes(RoleType.Owner)) missing.push(m.fullName);
      continue;
    }
    const byWeek = Object.fromEntries(s.weeks.map((w) => [w.weekStart, { total: w.totalHours, overtime: w.overtimeHours }]));
    (groups.find((g) => g.id === m.positionId) ?? rest).people.push({ id: m.id, name: m.fullName, total: s.totalHours, overtime: s.overtimeHours, byWeek });
  }
  for (const g of [...groups, rest]) g.people.sort((a, b) => b.total - a.total);

  const people = [...groups, rest].flatMap((g) => g.people);
  const weeks: ReportWeek[] = [];
  for (let start = mondayOf(new Date(`${from}T00:00:00Z`)); start <= to; start = addDaysIso(start, 7)) {
    const end = addDaysIso(start, 6);
    weeks.push({ start, from: start < from ? from : start, to: end > to ? to : end, ...sum(people.map((p) => p.byWeek[start] ?? NONE)) });
  }

  return { ...sum(people), weeks, groups: [...groups, rest].filter((g) => g.people.length > 0), missing };
}
