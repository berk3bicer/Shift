import type { CSSProperties, ReactNode } from "react";
import type { ShiftDto } from "@/lib/types";
import { cn } from "@/lib/cn";
import { formatDayLong } from "@/lib/date";
import { positionTone } from "@/lib/position-color";
import type { GridRow, ScheduleGrid } from "@/lib/schedule-grid";

// Yöneticinin çizelgesinin (schedule/WeekGrid) salt okunur hali: aynı satırlar, aynı görev bantları,
// aynı renkler. Yan tutulan telefona yedi gün birden sığsın diye sütunlar dar, düğme ve toplam yok.
// Gün başlığı üstte, adlar solda yerinde durur. Bakan kişinin kendi satırı koyu adla ayrılır.
export default function TeamWeekTable({ grid, days, todayStr, meId, renderCard, corner }: {
  grid: ScheduleGrid;
  days: { iso: string; name: string }[];
  todayStr: string;
  meId: string;
  renderCard: (shift: ShiftDto, row: GridRow | null) => ReactNode;
  /** Hep görünen sol üst köşe: kapatma düğmesi (tam ekranda). */
  corner?: ReactNode;
}) {
  const SIDE = "sticky left-0 z-10 border-r border-line px-2 text-left font-normal";
  const cells = (shiftsOf: (iso: string) => ShiftDto[], row: GridRow | null) =>
    days.map((d, i) => (
      <td
        key={d.iso}
        className={cn(
          "h-8 border-line p-0.5 align-middle",
          i > 0 && "border-l",
          row && "border-t",
          d.iso === todayStr ? "bg-accent-soft/60" : row?.userId === meId && "bg-ink/[0.045]",
        )}
      >
        <div className="space-y-0.5">{shiftsOf(d.iso).map((s) => renderCard(s, row))}</div>
      </td>
    ));

  return (
    <table className="w-full min-w-[30rem] table-fixed border-separate border-spacing-0 bg-surface">
      <caption className="sr-only">Haftalık çizelge: satırlar kişiler, sütunlar günler</caption>
      <colgroup>
        <col className="w-28 lg:w-40" />
        {days.map((d) => <col key={d.iso} />)}
      </colgroup>
      <thead>
        <tr>
          <td className="sticky left-0 top-0 z-30 border-b border-r border-line bg-surface p-0">{corner}</td>
          {days.map((d, i) => {
            const today = d.iso === todayStr;
            return (
              <th
                key={d.iso}
                scope="col"
                aria-label={`${formatDayLong(d.iso)}${today ? ", bugün" : ""}`}
                className={cn(
                  "sticky top-0 z-20 border-b border-line px-1 py-1.5 font-normal",
                  i > 0 && "border-l",
                  today ? "bg-[color-mix(in_oklab,var(--color-accent-soft)_60%,var(--color-surface))]" : "bg-surface",
                )}
              >
                <span className="flex items-baseline justify-center gap-1">
                  <span className="text-[15px] font-semibold leading-5 tabular-nums text-ink">{Number(d.iso.slice(8, 10))}</span>
                  <span className="text-xs text-ink-soft">{d.name}</span>
                </span>
              </th>
            );
          })}
        </tr>
      </thead>

      {days.some((d) => grid.open[d.iso].length > 0) && (
        <tbody>
          <tr className="bg-subtle">
            <th scope="row" className={cn(SIDE, "bg-subtle text-xs font-medium leading-4 text-ink")}>Açık vardiyalar</th>
            {cells((iso) => grid.open[iso], null)}
          </tr>
        </tbody>
      )}

      {grid.groups.map((g) => (
        <tbody key={g.id} style={{ "--tone": positionTone(g.color) } as CSSProperties}>
          <tr className="text-tone-ink">
            <th scope="rowgroup" className={cn(SIDE, "border-t bg-tone-soft py-1 text-xs font-semibold leading-4 wrap-anywhere")}>{g.name}</th>
            <td colSpan={days.length} className="border-t border-line bg-tone-soft" />
          </tr>
          {g.rows.map((row) => {
            const mine = row.userId === meId;
            return (
              <tr key={row.userId}>
                <th scope="row" className={cn(SIDE, "border-t py-1 text-[13px] leading-4 wrap-break-word", mine ? "bg-primary font-semibold text-on-primary" : "bg-surface font-medium text-ink")}>
                  {row.name}
                  {mine && <span className="sr-only"> (sen)</span>}
                </th>
                {cells((iso) => row.byDay[iso], row)}
              </tr>
            );
          })}
        </tbody>
      ))}
    </table>
  );
}
