import type { ChecklistReadingDto, LogbookItemDto, LogbookRunDto } from "@/lib/types";

// Hijyen defterinin ekran ve kâğıt düzeni: her liste bir tablo, satır gün, sütun ölçüm.
// Sayı olmayan maddeler tek sütunda toplanır; yirmi maddelik temizlik listesi kâğıda sığsın.
export interface LogColumn {
  key: string;
  text: string;
  unit: string | null;
  min: number | null;
  max: number | null;
}
export interface LogRow {
  runId: string;
  day: string;
  cells: (LogbookItemDto | null)[]; // sütun sırasında; o gün bu madde yoksa null
  people: string[];
  others: { done: number; total: number; photos: number; missing: string[] };
}
export interface LogTable {
  id: string;
  name: string;
  type: number;
  columns: LogColumn[];
  rows: LogRow[];
}
export interface LogNote {
  key: string;
  day: string;
  list: string;
  item: string;
  unit: string | null;
  reading: ChecklistReadingDto | null; // null = yapılamayan madde
  note: string | null; // null = düzeltme notu yazılmamış
  by: string | null;
  at: string | null;
}

// Sınır ay içinde değiştiyse madde iki ayrı sütun olur; eski ölçüm yeni sınırla okunmasın.
const columnKey = (i: LogbookItemDto) => JSON.stringify([i.text, i.unit, i.min, i.max]);
const isNumber = (i: LogbookItemDto) => i.kind === 1;

export function logTables(runs: LogbookRunDto[]): LogTable[] {
  const tables = new Map<string, LogTable>();
  for (const run of runs) {
    const table = tables.get(run.checklistId) ?? { id: run.checklistId, name: run.name, type: run.type, columns: [], rows: [] };
    tables.set(run.checklistId, table);
    table.name = run.name; // turlar eskiden yeniye: son ad geçerli
    table.type = run.type;
    for (const i of run.items.filter(isNumber)) {
      const key = columnKey(i);
      if (!table.columns.some((c) => c.key === key)) table.columns.push({ key, text: i.text, unit: i.unit, min: i.min, max: i.max });
    }
  }
  for (const run of runs) {
    const table = tables.get(run.checklistId)!;
    const names = run.items.flatMap((i) => [i.byName, ...i.readings.map((r) => r.byName)]);
    const others = run.items.filter((i) => !isNumber(i));
    table.rows.push({
      runId: run.runId,
      day: run.day,
      cells: table.columns.map((c) => run.items.find((i) => isNumber(i) && columnKey(i) === c.key) ?? null),
      people: [...new Set(names.filter((n): n is string => !!n))],
      others: {
        done: others.filter((i) => i.isChecked).length,
        total: others.length,
        photos: run.items.reduce((n, i) => n + i.photoCount, 0),
        missing: others.filter((i) => !i.isChecked && !i.isSkipped).map((i) => i.text),
      },
    });
  }
  return [...tables.values()].sort((a, b) => a.type - b.type || a.name.localeCompare(b.name, "tr"));
}

/** A4'e sığacak parçalar: tabloda en çok `size` ölçüm yan yana durur; hiç ölçüm yoksa tek boş parça. */
export function columnChunks(columns: LogColumn[], size = 6): { from: number; columns: LogColumn[] }[] {
  const chunks = [];
  for (let from = 0; from < Math.max(columns.length, 1); from += size) chunks.push({ from, columns: columns.slice(from, from + size) });
  return chunks;
}

/** Sınır dışı ölçümler ve yapılamayan maddeler, eskiden yeniye. */
export function logNotes(runs: LogbookRunDto[]): LogNote[] {
  return runs.flatMap((run) =>
    run.items.flatMap((i, n): LogNote[] => {
      const base = { day: run.day, list: run.name, item: i.text, unit: i.unit };
      const out = i.readings.filter((r) => r.isOut).map((r, k): LogNote => ({
        ...base, key: `${run.runId}-${n}-${k}`, reading: r, note: r.correction, by: r.byName, at: r.at,
      }));
      return i.isSkipped ? [...out, { ...base, key: `${run.runId}-${n}-s`, reading: null, note: i.note, by: i.byName, at: i.at }] : out;
    }),
  );
}
