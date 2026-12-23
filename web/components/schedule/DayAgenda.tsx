"use client";

import { useState, type CSSProperties, type ReactNode } from "react";
import { Plus } from "lucide-react";
import type { ShiftDto } from "@/lib/types";
import { cn } from "@/lib/cn";
import { formatDayLong } from "@/lib/date";
import { positionTone } from "@/lib/position-color";
import { NO_POSITION, type GridRow, type ScheduleGrid } from "@/lib/schedule-grid";
import { Card } from "@/components/ui";

// Telefon çizelgesi: üstte haftanın günleri, altta seçilen gün çalışanlar. Tablodaki sıra ve
// renkler aynı; başlıktaki artı o görevde vardiya ekler.
export default function DayAgenda({
  grid,
  days,
  todayStr,
  renderCard,
  onAdd,
}: {
  grid: ScheduleGrid;
  days: { iso: string; name: string }[];
  todayStr: string;
  renderCard: (shift: ShiftDto, row: GridRow | null) => ReactNode;
  onAdd: (dayIso: string, positionId?: string) => void;
}) {
  const [selected, setSelected] = useState(() => (days.some((d) => d.iso === todayStr) ? todayStr : days[0].iso));
  const open = grid.open[selected];
  const add = (label: string, positionId?: string) => (
    <button
      type="button"
      onClick={() => onAdd(selected, positionId)}
      aria-label={label}
      className="-my-1 -mr-2 flex size-10 shrink-0 items-center justify-center rounded-lg active:bg-ink/[0.06]"
    >
      <Plus aria-hidden="true" className="size-4" />
    </button>
  );

  return (
    <div className="space-y-3 md:hidden">
      <div role="group" aria-label="Gün seç" className="sticky top-(--shell-top) z-20 -mx-4 grid grid-cols-7 gap-1 border-b border-line bg-canvas px-3 py-2">
        {days.map((day) => {
          const active = day.iso === selected;
          return (
            <button
              key={day.iso}
              type="button"
              aria-pressed={active}
              aria-label={`${formatDayLong(day.iso)}${day.iso === todayStr ? ", bugün" : ""}`}
              onClick={() => setSelected(day.iso)}
              className={cn(
                "relative flex flex-col items-center rounded-lg py-1.5 transition-colors duration-100",
                active ? "bg-primary text-on-primary" : "text-ink active:bg-ink/[0.06]",
              )}
            >
              <span className={cn("text-label", !active && "text-muted")}>{day.name}</span>
              <span className="text-base font-semibold leading-5 tabular-nums">{Number(day.iso.slice(8, 10))}</span>
              {day.iso === todayStr && <span aria-hidden="true" className="absolute right-1.5 top-1.5 size-1.5 rounded-full bg-accent" />}
            </button>
          );
        })}
      </div>

      <Card className="overflow-hidden">
        <section className="bg-subtle">
          <h2 className="flex items-center justify-between py-1 pl-4 pr-3 text-[13px] font-medium text-ink">
            Açık vardiyalar
            {add("Açık vardiya ekle")}
          </h2>
          {open.length > 0 && <div className="space-y-2 px-3 pb-3">{open.map((s) => renderCard(s, null))}</div>}
        </section>
        {grid.groups.map((g) => {
          const cards = g.rows.flatMap((r) => r.byDay[selected].map((s) => renderCard(s, r)));
          return (
            <section key={g.id} style={{ "--tone": positionTone(g.color) } as CSSProperties} className="border-t border-line">
              <h2 className="flex items-center gap-2 bg-tone-soft py-1 pl-4 pr-3 text-[13px] font-semibold text-tone-ink">
                <span className="min-w-0 flex-1">{g.name}</span>
                {add(`${g.name} için vardiya ekle`, g.id === NO_POSITION ? undefined : g.id)}
              </h2>
              {cards.length > 0 && <div className="space-y-2 p-3">{cards}</div>}
            </section>
          );
        })}
      </Card>
    </div>
  );
}
