import type { CSSProperties, ReactNode } from "react";
import { Plus, TriangleAlert } from "lucide-react";
import type { ShiftDto } from "@/lib/types";
import { cn } from "@/lib/cn";
import { formatDayLong } from "@/lib/date";
import { formatHours } from "@/lib/format";
import { positionTone } from "@/lib/position-color";
import type { GridRow, ScheduleGrid } from "@/lib/schedule-grid";
import { Card } from "@/components/ui";
import type { DropTarget } from "./useShiftDrag";

/** "week" ya da günün tarihi. */
export type DraftFocus = string | null;

type Day = { iso: string; name: string };

// Bilgisayar ve tablet çizelgesi: satırlar kişi, sütunlar gün. Kişiler görev bandının altında
// toplanır. En üstte kişi bekleyen vardiyalar.
// Her bilgi tek yerde durur: taslak sayısı gün başlığında, toplamlar tablonun altındaki özette.
export default function WeekGrid({
  grid,
  days,
  drafts,
  draftFocus,
  onDraftFocus,
  todayStr,
  limitHours,
  dragging,
  over,
  blocked,
  offLabel,
  renderCard,
  onAdd,
}: {
  grid: ScheduleGrid;
  days: Day[];
  /** Gün başına yayınlanmamış vardiya sayısı. */
  drafts: Map<string, number>;
  /** Öne çıkan taslaklar: bütün hafta, tek gün ya da hiçbiri. */
  draftFocus: DraftFocus;
  onDraftFocus: (next: DraftFocus) => void;
  todayStr: string;
  limitHours: number;
  dragging: boolean;
  /** Taşınan kartın üzerinde durduğu hücre. */
  over: DropTarget | null;
  blocked: boolean;
  offLabel: (userId: string, dayIso: string) => { short: string; full: string } | null;
  renderCard: (shift: ShiftDto, row: GridRow | null) => ReactNode;
  onAdd: (userId: string | null, dayIso: string | null) => void;
}) {
  // Bütün hücreler bırakma hedefidir; boş hücre tıklanınca o kişi ve gün seçili ekleme açılır.
  const cell = (day: Day, row: GridRow | null) => {
    const cards = row ? row.byDay[day.iso] : grid.open[day.iso];
    const off = row && cards.length === 0 && offLabel(row.userId, day.iso);
    const isOver = over !== null && over.dayIso === day.iso && over.userId === (row?.userId ?? null);
    return (
      <td
        key={day.iso}
        data-drop-day={day.iso}
        data-drop-user={row?.userId ?? ""}
        className={cn(
          "relative h-[2.375rem] border-line p-1 not-first-of-type:border-l align-top transition-colors duration-100",
          row && "border-t",
          isOver ? (blocked ? "bg-danger-soft inset-ring-2 inset-ring-danger/50" : "bg-accent-soft inset-ring-2 inset-ring-accent") : day.iso === todayStr && "bg-accent-soft/35",
        )}
      >
        {cards.length > 0 ? (
          <div className="space-y-1">
            {cards.map((s) => renderCard(s, row))}
          </div>
        ) : (
          // Klavye sırasına girmez: yüzü aşkın boş hücre yerine satır başındaki artı kullanılır.
          <button
            type="button"
            tabIndex={-1}
            onClick={() => onAdd(row?.userId ?? null, day.iso)}
            aria-label={`${row?.name ?? "Açık vardiya"}, ${formatDayLong(day.iso)}: vardiya ekle${off ? ` (${off.full})` : ""}`}
            title={off ? off.full : undefined}
            className="group/add absolute inset-1 flex items-center justify-center rounded-md px-1 text-label text-faint transition-colors duration-100 hover:bg-ink/[0.045]"
          >
            {off && <span className="group-hover/add:opacity-0">{off.short}</span>}
            <Plus
              aria-hidden="true"
              className={cn("absolute size-4 text-muted opacity-0 group-hover/add:opacity-100", !off && "pointer-coarse:opacity-25")}
            />
          </button>
        )}
      </td>
    );
  };

  const addButton = (label: string, onClick: () => void) => !dragging && (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="absolute right-1.5 top-1/2 flex size-7 -translate-y-1/2 items-center justify-center rounded-md border border-line-strong bg-surface text-ink-soft opacity-0 transition-[opacity,background-color,color] duration-100 hover:bg-subtle hover:text-ink focus-visible:opacity-100 group-hover/side:opacity-100 pointer-coarse:hidden"
    >
      <Plus aria-hidden="true" className="size-4" />
    </button>
  );
  const SIDE = "sticky left-0 z-10 border-r border-line text-left font-normal transition-colors duration-100";
  const aimed = (userId: string | null) => over !== null && over.userId === userId;

  return (
    <div className="@container hidden md:block">
      {/* Tablo sığıyorsa sayfayla kayar ve gün başlığı üstte kalır; sığmıyorsa kart yana kayar, kişi sütunu yerinde durur. */}
      <Card data-grid-scroll="" className="relative overflow-x-auto @min-[58rem]:overflow-visible">
        <table className="w-full min-w-[58rem] table-fixed border-separate border-spacing-0">
          <caption className="sr-only">Haftalık çizelge: satırlar kişiler, sütunlar günler</caption>
          <colgroup>
            <col className="w-[11.5rem]" />
            {days.map((d) => <col key={d.iso} />)}
          </colgroup>
          <thead>
            <tr>
              <td className="sticky left-0 z-30 rounded-tl-xl border-b border-r border-line bg-surface px-2 align-middle @min-[58rem]:top-(--shell-top)">
                {drafts.size > 0 && <DraftToggle wide on={draftFocus === "week"} onClick={() => onDraftFocus(draftFocus === "week" ? null : "week")}>Taslakları göster</DraftToggle>}
              </td>
              {days.map((day, i) => {
                const draft = drafts.get(day.iso);
                const isToday = day.iso === todayStr;
                const isOver = over?.dayIso === day.iso;
                return (
                  <th
                    key={day.iso}
                    scope="col"
                    aria-label={`${formatDayLong(day.iso)}${draft ? `, ${draft} taslak` : ""}${isToday ? ", bugün" : ""}`}
                    className={cn(
                      "z-20 border-b border-line px-3 pb-1.5 pt-2.5 text-left align-top font-normal transition-colors duration-100 @min-[58rem]:sticky @min-[58rem]:top-(--shell-top)",
                      i > 0 && "border-l",
                      i === 6 && "rounded-tr-xl",
                      isOver ? "bg-accent-soft" : isToday ? "bg-[color-mix(in_oklab,var(--color-accent-soft)_60%,var(--color-surface))]" : "bg-surface",
                    )}
                  >
                    <span className="flex items-baseline gap-1.5">
                      <span className="text-base font-semibold leading-5 tracking-tight tabular-nums text-ink">{Number(day.iso.slice(8, 10))}</span>
                      <span className="text-[13px] text-ink-soft">{day.name}</span>
                    </span>
                    {draft && (
                      <DraftToggle className="-ml-1.5" on={draftFocus === day.iso} label={`${formatDayLong(day.iso)}, ${draft} taslağı göster`} onClick={() => onDraftFocus(draftFocus === day.iso ? null : day.iso)}>
                        {draft} taslak
                      </DraftToggle>
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>

          <tbody>
            <tr className="bg-subtle">
              <th scope="row" className={cn(SIDE, "group/side px-3 py-1.5", aimed(null) ? "bg-accent-soft" : "bg-subtle")}>
                <span className="text-[13px] font-medium text-ink">Açık vardiyalar</span>
                {addButton("Açık vardiya ekle", () => onAdd(null, null))}
              </th>
              {days.map((d) => cell(d, null))}
            </tr>
          </tbody>

          {grid.groups.map((g) => (
            <tbody key={g.id} className="last:[&>tr:last-child>*:first-child]:rounded-bl-xl last:[&>tr:last-child>*:last-child]:rounded-br-xl" style={{ "--tone": positionTone(g.color) } as CSSProperties}>
              <tr className="text-tone-ink">
                <th scope="rowgroup" className={cn(SIDE, "border-t bg-tone-soft px-3 py-1.5 text-[13px] font-semibold leading-[18px] wrap-anywhere")}>{g.name}</th>
                <td colSpan={days.length} className="border-t border-line bg-tone-soft" />
              </tr>
              {g.rows.map((row) => (
                <tr key={row.userId}>
                  <th scope="row" className={cn(SIDE, "group/side border-t px-3 py-1.5", aimed(row.userId) ? "bg-accent-soft" : "bg-surface")}>
                    <span className="flex items-baseline gap-2">
                      <span className="min-w-0 flex-1 text-[13px] font-medium leading-4 text-ink wrap-anywhere">{row.name}</span>
                      {row.hours > 0 && (
                        <span
                          title={row.hours > limitHours ? `Haftalık ${formatHours(limitHours)} sınırının üstünde` : undefined}
                          className={cn("inline-flex shrink-0 items-center gap-1 text-xs leading-4 tabular-nums", row.hours > limitHours ? "font-medium text-warning-ink" : "text-muted")}
                        >
                          {row.hours > limitHours && <TriangleAlert aria-hidden="true" className="size-3" />}
                          {formatHours(row.hours)}
                          {row.hours > limitHours && <span className="sr-only">, haftalık {formatHours(limitHours)} sınırının üstünde</span>}
                        </span>
                      )}
                    </span>
                    {addButton(`${row.name} için vardiya ekle`, () => onAdd(row.userId, null))}
                  </th>
                  {days.map((d) => cell(d, row))}
                </tr>
              ))}
            </tbody>
          ))}
        </table>
      </Card>
    </div>
  );
}

/** Taslakları öne çıkaran düğme: basılıyken yayındaki vardiyalar açık tona iner. */
export function DraftToggle({ on, onClick, label, wide = false, className, children }: { on: boolean; onClick: () => void; label?: string; wide?: boolean; className?: string; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={label}
      onClick={onClick}
      className={cn(
        "inline-flex items-center rounded-md font-medium tabular-nums transition-[background-color,color,scale] duration-150 active:scale-[0.97] motion-reduce:active:scale-100",
        wide ? "h-9 w-full justify-center border px-2 text-[13px]" : "h-6 px-1.5 text-xs touch:h-9",
        on ? "border-accent/50 bg-accent-soft text-accent-ink inset-ring-1 inset-ring-accent/40" : wide ? "border-line-strong bg-surface text-ink hover:bg-subtle" : "text-ink-soft underline decoration-line-strong underline-offset-[3px] hover:bg-ink/[0.06] hover:text-ink",
        className,
      )}
    >
      {children}
    </button>
  );
}
