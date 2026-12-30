"use client";

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Plus } from "lucide-react";
import type { ShiftDto } from "@/lib/types";
import { cn } from "@/lib/cn";
import { formatDayLong, nowWallClock } from "@/lib/date";
import { minuteOfDay } from "@/lib/day-timeline";
import { placeOnAxis, weekAxis } from "@/lib/day-board";
import { positionTone } from "@/lib/position-color";
import { NO_POSITION, type GridGroup, type GridRow, type ScheduleGrid } from "@/lib/schedule-grid";
import { Avatar } from "@/components/ui";
import { DraftToggle, type DraftFocus } from "./WeekGrid";

const clock = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const DOTS = 4;

type Render = (shift: ShiftDto, row: GridRow | null) => ReactNode;
type OffLabel = (userId: string, dayIso: string) => { short: string; full: string } | null;
type Add = (dayIso: string, preset?: { positionId?: string; userId?: string }) => void;

// Telefon çizelgesi. Üstte haftanın günleri ve saatler, altta seçili gün: her vardiya saatine göre
// yerinde durur, sabahçı solda akşamcı sağda, boş kalan saat boş görünür. Günler yana kaydırılır.
// Sıra ve renkler tablodakiyle aynı (lib/schedule-grid).
// onAdd verilmezse salt okunurdur (personelin ekip çizelgesi): ekleme düğmeleri çizilmez.
export default function DayAgenda({
  grid,
  days,
  todayStr,
  offLabel,
  renderShift,
  onAdd,
  drafts,
  draftFocus,
  onDraftFocus,
  className,
}: {
  grid: ScheduleGrid;
  days: { iso: string; name: string }[];
  todayStr: string;
  offLabel?: OffLabel;
  renderShift: Render;
  onAdd?: Add;
  /** Yalnız yöneticide: günün taslak sayısı ve öne çıkarma. */
  drafts?: Map<string, number>;
  draftFocus?: DraftFocus;
  onDraftFocus?: (next: DraftFocus) => void;
  className?: string;
}) {
  const [index, setIndex] = useState(() => Math.max(0, days.findIndex((d) => d.iso === todayStr)));
  // İlk çizimde yalnız seçili gün vardır; diğerleri yanına eklenince kaydırma yeri sessizce ayarlanır.
  const [ready, setReady] = useState(false);
  const pagerRef = useRef<HTMLDivElement>(null);
  const indexRef = useRef(index);
  useEffect(() => { indexRef.current = index; }, [index]);
  const selected = days[index];

  useEffect(() => {
    const id = setTimeout(() => setReady(true), 0);
    return () => clearTimeout(id);
  }, []);
  useLayoutEffect(() => {
    const el = pagerRef.current;
    if (!ready || !el) return;
    // Genişlik değişince (telefon dönünce) seçili gün yerinde kalsın.
    const keep = () => { el.scrollLeft = indexRef.current * el.clientWidth; };
    keep();
    const watcher = new ResizeObserver(keep);
    watcher.observe(el);
    return () => watcher.disconnect();
  }, [ready]);
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const read = () => setNow(minuteOfDay(nowWallClock(), todayStr));
    const first = setTimeout(read, 0);
    const timer = setInterval(read, 30_000);
    return () => { clearTimeout(first); clearInterval(timer); };
  }, [todayStr]);

  function go(next: number) {
    const el = pagerRef.current;
    setIndex(next);
    const near = Math.abs(next - index) === 1 && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el?.scrollTo({ left: next * el.clientWidth, behavior: near ? "smooth" : "instant" });
  }

  const all = [...grid.groups.flatMap((g) => g.rows.flatMap((r) => Object.values(r.byDay).flat())), ...Object.values(grid.open).flat()];
  const axis = weekAxis(all);
  const countOf = (iso: string) => grid.open[iso].length + grid.groups.reduce((n, g) => n + g.rows.reduce((m, r) => m + r.byDay[iso].length, 0), 0);
  const at = (m: number) => `${((m - axis.from) / (axis.to - axis.from)) * 100}%`;
  const live = selected.iso === todayStr && now !== null && now > axis.from && now < axis.to ? now : null;

  // O gün hangi görevlerde vardiya var, açık kalan var mı: günün altındaki noktalar.
  const dotsOf = (iso: string) => grid.groups.filter((g) => g.rows.some((r) => r.byDay[iso].length > 0)).slice(0, DOTS - (grid.open[iso].length > 0 ? 1 : 0));

  return (
    <div className={className}>
      <div className="sticky top-(--shell-top) z-20 -mx-4 border-b border-line bg-surface">
        <div role="group" aria-label="Gün seç" className="grid grid-cols-7 px-2 pt-2">
          {days.map((day, i) => {
            const active = i === index;
            const today = day.iso === todayStr;
            return (
              <button
                key={day.iso}
                type="button"
                aria-pressed={active}
                aria-label={`${formatDayLong(day.iso)}${today ? ", bugün" : ""}`}
                onClick={() => go(i)}
                className="group flex flex-col items-center gap-1 rounded-lg pb-1.5"
              >
                <span className={cn("text-xs", active ? "font-semibold text-ink" : "text-muted")}>{day.name}</span>
                <span
                  className={cn(
                    "flex size-9 items-center justify-center rounded-full text-[15px] font-semibold tabular-nums transition-[background-color,color] duration-150",
                    active ? "bg-primary text-on-primary" : today ? "bg-accent-soft text-accent-ink" : "text-ink group-active:bg-ink/[0.06]",
                  )}
                >
                  {Number(day.iso.slice(8, 10))}
                </span>
                <span aria-hidden="true" className="flex h-1.5 items-center gap-[3px]">
                  {grid.open[day.iso].length > 0 && <span className="size-1.5 rounded-full border-[1.5px] border-ink-soft" />}
                  {dotsOf(day.iso).map((g) => (
                    <span key={g.id} style={{ backgroundColor: positionTone(g.color) }} className="size-1.5 rounded-full" />
                  ))}
                </span>
              </button>
            );
          })}
        </div>
        <div aria-hidden="true" className="relative mx-4 h-7 text-[11px] leading-5 tabular-nums text-muted">
          {axis.ticks.map((m) => (
            <span
              key={m}
              style={{ left: at(m) }}
              className={cn("absolute top-1 -translate-x-1/2", live !== null && Math.abs(m - live) / (axis.to - axis.from) < 0.12 && "invisible")}
            >
              {clock(m)}
            </span>
          ))}
          {live !== null && (
            <span style={{ left: `clamp(1.25rem, ${at(live)}, 100% - 1.25rem)` }} className="absolute top-1 -translate-x-1/2 rounded-md bg-ink px-1.5 font-medium text-white">
              {clock(live)}
            </span>
          )}
        </div>
      </div>

      <div
        ref={pagerRef}
        onScroll={(e) => {
          if (!ready) return;
          const i = Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth);
          if (days[i] && i !== indexRef.current) setIndex(i);
        }}
        className="ui-pager -mx-4 flex snap-x snap-mandatory items-stretch overflow-x-auto overscroll-x-contain border-b border-line bg-surface"
      >
        {days.map((day, i) => (
          <section
            key={day.iso}
            aria-label={formatDayLong(day.iso)}
            inert={i !== index}
            className={cn("relative w-full shrink-0 snap-start snap-always px-4 pb-6", !ready && i !== index && "hidden")}
          >
            {drafts?.has(day.iso) && (
              <div className="relative flex min-h-12 items-center justify-between gap-3 pt-2 text-[13px] text-muted">
                <span>{drafts.get(day.iso)} taslak, ekip henüz görmüyor</span>
                {/* Günün hepsi taslaksa ayıracak bir şey yoktur. */}
                {drafts.get(day.iso)! < countOf(day.iso) && <DraftToggle
                  className="-mr-1.5 h-10! text-[13px]!"
                  on={draftFocus === day.iso || draftFocus === "week"}
                  label={`${formatDayLong(day.iso)}, taslakları göster`}
                  onClick={() => onDraftFocus?.(draftFocus === day.iso || draftFocus === "week" ? null : day.iso)}
                >
                  Göster
                </DraftToggle>}
              </div>
            )}
            <Day
              iso={day.iso}
              grid={grid}
              axis={axis}
              // Saat çizgileri ve "şu an": vardiyaların arkasında.
              lines={
                <div aria-hidden="true" className="pointer-events-none absolute inset-0">
                  {axis.ticks.map((m) => <span key={m} style={{ left: at(m) }} className="absolute inset-y-0 w-px bg-line/70" />)}
                  {day.iso === todayStr && live !== null && <span style={{ left: at(live) }} className="absolute inset-y-0 w-px bg-ink" />}
                </div>
              }
              offLabel={offLabel}
              renderShift={renderShift}
              onAdd={onAdd}
            />
          </section>
        ))}
      </div>

      {onAdd && (
        <button
          type="button"
          onClick={() => onAdd(selected.iso)}
          aria-label={`Vardiya ekle, ${formatDayLong(selected.iso)}`}
          className="fixed bottom-[calc(var(--bar)+1rem)] right-[calc(1rem+env(safe-area-inset-right))] z-20 flex size-14 items-center justify-center rounded-2xl bg-primary text-on-primary shadow-float transition-[scale] duration-150 active:scale-95 motion-reduce:active:scale-100"
        >
          <Plus aria-hidden="true" className="size-6" />
        </button>
      )}
    </div>
  );
}

function Day({ iso, grid, axis, lines, offLabel, renderShift, onAdd }: {
  iso: string;
  grid: ScheduleGrid;
  axis: ReturnType<typeof weekAxis>;
  lines: ReactNode;
  offLabel?: OffLabel;
  renderShift: Render;
  onAdd?: Add;
}) {
  const open = grid.open[iso];
  const resting = grid.groups.flatMap((g) => g.rows.filter((r) => r.byDay[iso].length === 0).map((r) => ({ group: g, row: r })));
  const empty = open.length === 0 && grid.groups.every((g) => g.rows.every((r) => r.byDay[iso].length === 0));

  const lane = (shift: ShiftDto, row: GridRow | null) => {
    const { left, width } = placeOnAxis(shift, axis);
    return (
      <li key={shift.id} className="flex">
        {/* Yazısı sığmayan kısa vardiya sağa taşacağına sola kayar. */}
        <span aria-hidden="true" style={{ flexBasis: `${left}%` }} className="min-w-0 shrink grow-0" />
        <div style={{ width: `${width}%` }} className="min-w-min shrink-0">{renderShift(shift, row)}</div>
      </li>
    );
  };

  return (
    <>
    <div className="relative pb-5 [&>section]:relative">
      {!empty && lines}
      {open.length > 0 && (
        <section className="pt-3">
          <h2 className="pb-1.5 text-[13px] font-semibold text-ink"><span className="bg-surface pr-2">Açık vardiyalar</span></h2>
          <ul className="space-y-1.5">{open.map((s) => lane(s, null))}</ul>
        </section>
      )}

      {empty ? (
        <p className="bg-surface py-10 text-center text-sm text-muted">{onAdd ? "Bu güne vardiya yazılmadı." : "Bu gün kimsenin vardiyası yok."}</p>
      ) : (
        grid.groups.map((g) => {
          const rows = g.rows.flatMap((row) => row.byDay[iso].map((shift) => ({ shift, row })));
          rows.sort((a, b) => a.shift.startTime.localeCompare(b.shift.startTime) || a.row.name.localeCompare(b.row.name, "tr"));
          if (rows.length === 0 && (g.id === NO_POSITION || !onAdd)) return null;
          return (
            <section key={g.id} style={{ "--tone": positionTone(g.color) } as CSSProperties} className="pt-4">
              <h2 className="pb-1.5 text-[13px] font-semibold text-tone-ink"><span className="bg-surface pr-2">{g.name}</span></h2>
              {rows.length > 0 ? (
                <ul className="space-y-1.5">{rows.map(({ shift, row }) => lane(shift, row))}</ul>
              ) : (
                <EmptyLane group={g} onAdd={() => onAdd?.(iso, { positionId: g.id })} />
              )}
            </section>
          );
        })
      )}

    </div>

      {resting.length > 0 && (
        <section>
          <h2 className="pb-2 text-[13px] font-semibold text-ink">Vardiyası olmayanlar</h2>
          <ul className="flex flex-wrap gap-2">
            {resting.map(({ group, row }) => {
              const off = offLabel?.(row.userId, iso);
              const chip = "flex h-10 items-center gap-2 rounded-full border border-line bg-surface pl-1.5 pr-3 text-[13px] font-medium text-ink";
              const face = (
                <>
                  <Avatar name={row.name} size="sm" toned />
                  {row.name}
                  {off && <span className="font-normal text-muted">{off.short}</span>}
                </>
              );
              return (
                <li key={row.userId} style={{ "--tone": positionTone(group.color) } as CSSProperties}>
                  {onAdd ? (
                    <button
                      type="button"
                      onClick={() => onAdd(iso, { userId: row.userId })}
                      aria-label={`${row.name}${off ? `, ${off.full}` : ""}. Vardiya ekle`}
                      className={cn(chip, "transition-[scale,background-color] duration-150 active:scale-[0.97] active:bg-subtle motion-reduce:active:scale-100")}
                    >
                      {face}
                    </button>
                  ) : (
                    <span className={chip}>{face}</span>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </>
  );
}

function EmptyLane({ group, onAdd }: { group: GridGroup; onAdd: () => void }) {
  return (
    <button
      type="button"
      onClick={onAdd}
      className="flex h-11 w-full items-center gap-2 rounded-[10px] border border-dashed border-line-strong bg-surface px-3 text-[13px] text-muted transition-colors active:bg-subtle"
    >
      <Plus aria-hidden="true" className="size-4" />
      {group.name} için vardiya ekle
    </button>
  );
}
