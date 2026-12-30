import { isLate } from "./checklist";
import { addDaysIso, formatDayShort } from "./date";
import { ShiftStatus, type ChecklistRunSummaryDto, type ShiftDto, type TaskItemDto } from "./types";

// Ana sayfadaki "Bugünün işleri": bugünün kontrol listeleri ve bugün yapılabilecek açık görevler.

export interface DayWork {
  key: string;
  href: "/checklists" | "/tasks";
  title: string;
  detail: string | null;
  state: "late" | "open" | "done";
  /** Listenin ne kadarı bitti (0–1); görevde yok. */
  progress: number | null;
  /** Görevin sahibi; görev bir pozisyona ya da kimseye verilmemişse yok. */
  person: string | null;
}

const RANK = { late: 0, open: 1, done: 2 };

/** Geciken üstte, biten altta. Son günü ileride olan görev bugünün işi değildir; biten görev de yazılmaz. */
export function dayWork(runs: ChecklistRunSummaryDto[], tasks: TaskItemDto[], today: string, now: string): DayWork[] {
  const lists = runs.map((r): DayWork => ({
    key: r.id,
    href: "/checklists",
    title: r.checklistName,
    detail: r.completedAt ? "Bitti" : `${r.totalCount} maddenin ${r.checkedCount} tanesi yapıldı`,
    state: r.completedAt ? "done" : isLate(r, now) ? "late" : "open",
    progress: r.completedAt ? 1 : r.totalCount > 0 ? r.checkedCount / r.totalCount : 0,
    person: null,
  }));
  const open = tasks
    .filter((t) => t.status !== 2 && (!t.dueDate || t.dueDate.slice(0, 10) <= today))
    .sort((a, b) => (a.dueDate ?? "9").localeCompare(b.dueDate ?? "9") || b.priority - a.priority)
    .map((t): DayWork => {
      const late = !!t.dueDate && t.dueDate.slice(0, 10) < today;
      const due = late ? `son gün ${formatDayShort(t.dueDate!.slice(0, 10))}` : t.dueDate ? "son gün bugün" : null;
      return { key: t.id, href: "/tasks", title: t.title, detail: [t.assignedUserName ?? t.assignedPositionName, due].filter(Boolean).join(", ") || null, state: late ? "late" : "open", progress: null, person: t.assignedUserName ?? null };
    });
  return [...lists, ...open].sort((a, b) => RANK[a.state] - RANK[b.state]);
}

/** Yarının özeti: kaç kişi, ilk vardiya kaçta, kaç vardiya boşta, yayında mı. */
export function tomorrowText(shifts: ShiftDto[], today: string): string {
  const day = addDaysIso(today, 1);
  const list = shifts.filter((s) => s.startTime.slice(0, 10) === day);
  if (list.length === 0) return "vardiya yazılmadı";
  const people = new Set(list.flatMap((s) => s.userId ?? [])).size;
  const open = list.filter((s) => !s.userId).length;
  const drafts = list.filter((s) => s.status === ShiftStatus.Draft).length;
  const first = list.map((s) => s.startTime.slice(11, 16)).sort()[0];
  return [people > 0 && `${people} kişi`, `ilk vardiya ${first}`, open > 0 && `${open} vardiya açık`, drafts > 0 && (drafts === list.length ? "henüz yayınlanmadı" : `${drafts} tanesi taslak`)].filter(Boolean).join(", ");
}
