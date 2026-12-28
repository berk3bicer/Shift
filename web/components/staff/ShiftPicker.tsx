"use client";

import { useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import MyWeekCard from "@/components/staff/MyWeekCard";
import { Card, EmptyState, IconButton, PeriodLabel, PeriodNav } from "@/components/ui";
import { addDaysIso, formatDayLong, formatDayRange } from "@/lib/date";
import { weekAxis } from "@/lib/day-board";
import { myWeeks } from "@/lib/my-weeks";
import { positionTone } from "@/lib/position-color";
import { hoursText, weekCount, type WeekShift } from "@/lib/shift-swap";

const WEEK_TITLES = ["Bu hafta", "Gelecek hafta"];

// Vardiya seçici: "Vardiyalarım"daki renkli hafta kartı, haftalar arasında gezilir.
// Vardiyası seçilebilen ilk haftada (dışarıdan bir vardiya verildiyse onunkinde) açılır.
export default function ShiftPicker<T extends WeekShift>({
  shifts,
  selectedId,
  focusId,
  onSelect,
  blockedReason,
  place,
  today,
  now,
  monday,
  summaryLabel = "Seçtiğin vardiya",
  emptyTitle,
  emptyDescription,
}: {
  shifts: T[];
  selectedId: string | null;
  /** Seçilemese de açılışta haftası gösterilecek vardiya. */
  focusId?: string | null;
  onSelect: (shift: T) => void;
  blockedReason?: (shift: T) => string | null;
  /** Birden çok şube varsa vardiyanın şube adı. */
  place?: (shift: T) => string | null;
  today: string;
  now: string;
  monday: string;
  summaryLabel?: string;
  emptyTitle: string;
  emptyDescription: string;
}) {
  const count = weekCount(shifts, monday);
  const weeks = myWeeks(shifts, [], monday, count, count);
  const [index, setIndex] = useState(() => {
    const has = (test: (s: T) => boolean) => weeks.findIndex((w) => w.days.some((d) => d.shifts.some(test)));
    const wanted = focusId ?? selectedId;
    const found = [
      has((s) => s.id === wanted),
      has((s) => s.endTime.slice(0, 16) > now && !blockedReason?.(s)),
      has((s) => s.endTime.slice(0, 16) > now),
    ].find((i) => i >= 0);
    return found ?? 0;
  });

  if (!shifts.some((s) => s.endTime.slice(0, 16) > now)) {
    return (
      <Card>
        <EmptyState compact icon={<CalendarDays />} title={emptyTitle} description={emptyDescription} />
      </Card>
    );
  }

  const at = Math.min(index, weeks.length - 1);
  const week = weeks[at];
  const range = formatDayRange(week.start, week.end);
  const title = WEEK_TITLES.find((_, i) => addDaysIso(monday, i * 7) === week.start) ?? null;
  const selected = shifts.find((s) => s.id === selectedId);
  const branch = selected ? place?.(selected) : null;

  return (
    <div className="space-y-3">
      <MyWeekCard
        key={week.start}
        week={week}
        axis={weekAxis(shifts)}
        title={title}
        today={today}
        now={now}
        pick={{ selectedId, onPick: onSelect, blockedReason }}
        emptyText="Bu haftada vardiya yok."
        header={
          <div className="px-3 pt-3">
            <PeriodNav label="Hafta" className="flex w-full">
              <IconButton label="Önceki hafta" type="button" disabled={at === 0} onClick={() => setIndex(at - 1)}>
                <ChevronLeft />
              </IconButton>
              <PeriodLabel className="flex-1">
                {title ? `${title}, ${range}` : range}
              </PeriodLabel>
              <IconButton label="Sonraki hafta" type="button" disabled={at === weeks.length - 1} onClick={() => setIndex(at + 1)}>
                <ChevronRight />
              </IconButton>
            </PeriodNav>
          </div>
        }
      />
      {selected && (
        <div key={selected.id} className="flex animate-rise-in items-start gap-3 rounded-xl border border-line-strong bg-surface px-4 py-3 motion-reduce:animate-none">
          <span aria-hidden="true" className="mt-1.5 size-2.5 shrink-0 rounded-full" style={{ backgroundColor: positionTone(selected.positionColor) }} />
          <div className="min-w-0">
            <p className="text-xs text-muted">{summaryLabel}</p>
            <p className="text-sm font-semibold text-ink">{formatDayLong(selected.startTime)}</p>
            <p className="break-words text-[13px] tabular-nums text-ink-soft">
              {hoursText(selected)}, {selected.positionName}
              {branch && `, ${branch}`}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
