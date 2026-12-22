import type { MeResponse, ShiftDto } from "./types";

// Personelin şu an çalıştığı şube: bugün vardiyası olan (ve kadrosunda bulunduğu) şube,
// yoksa birincil şubesi. Kontrol listesi ve vardiya defteri buna göre açılır.
export function workingBranch(
  me: Pick<MeResponse, "branches">,
  shifts: Pick<ShiftDto, "branchId" | "startTime" | "endTime">[],
  now: string, // İstanbul duvar saati, "yyyy-mm-ddTHH:mm"
) {
  const today = shifts
    .filter((s) => s.startTime.slice(0, 10) <= now.slice(0, 10) && s.endTime.slice(0, 16) >= now)
    .sort((a, b) => a.startTime.localeCompare(b.startTime));
  const earlier = shifts.filter((s) => s.startTime.slice(0, 10) === now.slice(0, 10));
  for (const s of [...today, ...earlier]) {
    const branch = me.branches.find((b) => b.id === s.branchId);
    if (branch) return branch;
  }
  return me.branches[0] ?? null;
}
