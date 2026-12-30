import { formatTime } from "./date";
import type { CommonTimeDto, ShiftDto } from "./types";

export type TimeRange = Pick<CommonTimeDto, "start" | "end">;

/**
 * Vardiya penceresindeki sık kullanılan saatler (en çok 3): önce seçili görevde en az 2 kez geçenler,
 * yetmezse öbür görevlerin toplamında en az 2 kez geçenlerle tamamlanır.
 */
export function commonTimes(
  history: CommonTimeDto[],
  week: Pick<ShiftDto, "positionId" | "startTime" | "endTime">[],
  positionId: string,
): TimeRange[] {
  const all = [...history, ...week.map((s) => ({ positionId: s.positionId, start: formatTime(s.startTime), end: formatTime(s.endTime), count: 1 }))];
  const ranked = (rows: CommonTimeDto[]) => {
    const totals = new Map<string, TimeRange & { count: number }>();
    for (const r of rows) {
      const key = `${r.start}-${r.end}`;
      totals.set(key, { start: r.start, end: r.end, count: (totals.get(key)?.count ?? 0) + r.count });
    }
    return [...totals]
      .filter(([, t]) => t.count >= 2)
      .sort((a, b) => b[1].count - a[1].count || a[0].localeCompare(b[0]));
  };
  const picked = new Map(ranked(all.filter((r) => r.positionId === positionId)).slice(0, 3));
  for (const [key, time] of ranked(all.filter((r) => r.positionId !== positionId))) {
    if (picked.size < 3 && !picked.has(key)) picked.set(key, time);
  }
  return [...picked.values()].map(({ start, end }) => ({ start, end }));
}
