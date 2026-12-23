import type { HTMLAttributes, ReactNode } from "react";
import clsx from "clsx";
import { DAYS, TODAY, clock, hours, weekHours, type Shift } from "../planner";
import { PEOPLE, POSITIONS, ShiftBlock, toneStyle } from "./parts";

// Haftalık çizelgenin yerleşimi (web/components/schedule/WeekGrid + DayList). Geniş kapta satırlar kişi,
// sütunlar gün; dar kapta seçili günün listesi. Eşik 44rem: altında "08:00–16:00" hücreye sığmaz. Hook yok: statik ekran da denenebilir kahraman da bunu çizer.

type Where = "cell" | "row";
export type CellProps = HTMLAttributes<HTMLDivElement> & Record<`data-${string}`, string | number>;

const GRID = "grid grid-cols-[minmax(6.75rem,8.5rem)_repeat(7,minmax(0,1fr))]";
const HEAD = "flex items-baseline gap-1 px-2 py-1.5";

/** Kişinin kendi görevinden başka bir işte çalıştığı vardiyada o görevin adı yazar. */
const noteOf = (s: Shift) => (s.who && PEOPLE[s.who] !== s.pos ? s.pos : undefined);

export function blockOf(s: Shift, where: Where) {
  return (
    <ShiftBlock
      pos={s.pos}
      start={clock(s.from)}
      end={clock(s.to)}
      open={!s.who}
      title={where === "row" ? (s.who ?? s.pos) : s.who ? undefined : s.pos}
      note={noteOf(s)}
      className={where === "row" ? "px-3! py-2.5! text-[14px]! leading-5!" : undefined}
    />
  );
}

export default function WeekGrid({
  shifts,
  day,
  renderShift = blockOf,
  cellProps,
  dayStrip,
}: {
  shifts: Shift[];
  /** Dar kapta görünen gün. */
  day: number;
  renderShift?: (s: Shift, where: Where) => ReactNode;
  cellProps?: (who: string | null, day: number) => CellProps;
  /** Dar kaptaki gün şeridi; verilmezse statik çizilir. */
  dayStrip?: ReactNode;
}) {
  const cell = (who: string | null, di: number) => {
    const { className, ...rest } = cellProps?.(who, di) ?? {};
    return (
      <div
        key={di}
        {...rest}
        className={clsx("min-h-8 space-y-1 border-l border-line p-[3px] transition-colors duration-150", di === TODAY && "bg-crema-soft/60", className)}
      >
        {shifts.filter((s) => s.who === who && s.day === di).map((s) => <span key={s.id} className="block">{renderShift(s, "cell")}</span>)}
      </div>
    );
  };
  const open = shifts.filter((s) => !s.who && s.day === day);

  return (
    <div className="@container">
      {/* Geniş: haftanın tamamı */}
      <div className="relative hidden rounded-lg border border-line bg-white shadow-[var(--shadow-chip)] @min-[44rem]:block">
        <div className={clsx(GRID, "border-b border-line")}>
          <span />
          {DAYS.map((d, i) => (
            <span key={d.n} className={clsx(HEAD, "border-l border-line", i === TODAY && "bg-crema-soft")}>
              <span className="text-[13px] font-semibold tabular-nums text-[#1c1713]">{d.n}</span>
              <span className="text-[11px] text-[#3a322b]">{d.short}</span>
            </span>
          ))}
        </div>
        <div className={clsx(GRID, "bg-[#f5f2ee]")}>
          <span className="self-center px-2.5 text-[11px] font-medium text-[#1c1713]">Açık vardiyalar</span>
          {DAYS.map((_, i) => cell(null, i))}
        </div>
        {POSITIONS.map((pos) => (
          <div key={pos}>
            <p style={toneStyle(pos)} className="border-t border-line bg-tone-soft px-2.5 py-[3px] text-[11px] font-semibold leading-4 text-tone-ink">
              {pos}
            </p>
            {Object.keys(PEOPLE).filter((n) => PEOPLE[n] === pos).map((name) => {
              const total = weekHours(shifts, name);
              return (
                <div key={name} className={clsx(GRID, "border-t border-line")}>
                  <span className="flex items-center gap-1.5 px-2.5 py-1">
                    <span className="min-w-0 flex-1 text-[11px] font-medium leading-tight text-[#1c1713]">{name}</span>
                    <span className={clsx("whitespace-nowrap text-[10px] tabular-nums", total > 45 ? "font-semibold text-warn-ink" : "text-muted")}>{hours(total)} sa</span>
                  </span>
                  {DAYS.map((_, i) => cell(name, i))}
                </div>
              );
            })}
          </div>
        ))}
      </div>

      {/* Dar: tek gün, isim ve saat tam yazar */}
      <div className="@min-[44rem]:hidden">
        {dayStrip ?? (
          <div className="grid grid-cols-7 gap-1">
            {DAYS.map((d, i) => (
              <span key={d.n} className={clsx("rounded-lg py-1.5 text-center text-[11px]", i === day ? "bg-[#2e1e16] text-white" : "text-muted")}>
                {d.short}
                <span className={clsx("block text-[14px] font-semibold tabular-nums", i !== day && "text-[#1c1713]")}>{d.n}</span>
              </span>
            ))}
          </div>
        )}
        <div className="mt-2 overflow-hidden rounded-lg border border-line bg-white shadow-[var(--shadow-chip)]">
          {open.length > 0 && (
            <div className="space-y-1.5 bg-[#f5f2ee] p-2">
              <p className="px-1 text-[12px] font-medium text-[#1c1713]">Açık vardiyalar</p>
              {open.map((s) => <span key={s.id} className="block">{renderShift(s, "row")}</span>)}
            </div>
          )}
          {POSITIONS.map((pos) => {
            const list = shifts.filter((s) => s.who && s.pos === pos && s.day === day).sort((a, b) => a.from - b.from);
            if (list.length === 0) return null;
            return (
              <div key={pos}>
                <p style={toneStyle(pos)} className="bg-tone-soft px-3 py-1 text-[12px] font-semibold text-tone-ink">{pos}</p>
                <div className="space-y-1.5 p-2">
                  {list.map((s) => <span key={s.id} className="block">{renderShift(s, "row")}</span>)}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
