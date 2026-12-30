import type { ShiftDto, TaskItemDto } from "./types";

// Personelin vardiya sayfası: bu vardiyada kimlerle çalışıyor, o gün ona hangi işler düşüyor.

export interface Coworker {
  userId: string;
  name: string;
  shifts: ShiftDto[]; // bölünmüş günde birden çok
}

/** Vardiyayla aynı anda çalışanlar; en çok birlikte olunan üstte. Açık vardiya ve ucu ucuna devir sayılmaz. */
export function coworkers(team: ShiftDto[], mine: ShiftDto): Coworker[] {
  const people = new Map<string, Coworker>();
  for (const s of team) {
    if (!s.userId || s.userId === mine.userId || togetherMinutes(s, mine) <= 0) continue;
    const person = people.get(s.userId) ?? { userId: s.userId, name: s.userFullName ?? "", shifts: [] };
    person.shifts.push(s);
    people.set(s.userId, person);
  }
  const total = (c: Coworker) => c.shifts.reduce((sum, s) => sum + togetherMinutes(s, mine), 0);
  return [...people.values()].sort((a, b) => total(b) - total(a) || a.name.localeCompare(b.name, "tr"));
}

/** Birlikte geçen süre, vardiyanın yüzdesi olarak: çubukta nereden başlar, ne kadar sürer. */
export function togetherSpan(other: ShiftDto, mine: ShiftDto): { left: number; width: number } {
  const length = Date.parse(mine.endTime) - Date.parse(mine.startTime);
  const from = Math.max(Date.parse(other.startTime), Date.parse(mine.startTime));
  return { left: ((from - Date.parse(mine.startTime)) / length) * 100, width: ((togetherMinutes(other, mine) * 60_000) / length) * 100 };
}

function togetherMinutes(a: ShiftDto, b: ShiftDto): number {
  return (Math.min(Date.parse(a.endTime), Date.parse(b.endTime)) - Math.max(Date.parse(a.startTime), Date.parse(b.startTime))) / 60_000;
}

/** O günün bitmemiş görevleri. Tarihsiz ve günü geçmiş olanlar yalnız bugünün vardiyasında çıkar. */
export function shiftTasks(tasks: TaskItemDto[], shift: ShiftDto, today: string): TaskItemDto[] {
  const day = shift.startTime.slice(0, 10);
  return tasks.filter((t) => {
    if (t.status === 2 || t.branchId !== shift.branchId) return false;
    const due = t.dueDate?.slice(0, 10) ?? null;
    return due === day || (day === today && (due === null || due < today));
  });
}
