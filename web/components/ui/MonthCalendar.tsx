"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { addDaysIso, mondayOf } from "@/lib/date";
import { cn } from "@/lib/cn";
import { IconButton } from "./Button";
import { Select } from "./Input";

export const MONTHS = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"];
const DAYS = ["Pzt", "Sal", "Çar", "Per", "Cum", "Cmt", "Paz"];

/** Ay takvimi: haftalar satır, hücreler gün. Neyin seçili olduğunu ve tıklayınca ne olacağını çağıran söyler. */
export function MonthCalendar({ month, onMonth, today, years, weekSelected, daySelected, dayInRange, dayDisabled, wholeWeek = false, dayLabel, onPick }: {
  month: string; // yyyy-MM
  onMonth: (month: string) => void;
  today: string;
  years: number[];
  weekSelected?: (monday: string) => boolean;
  daySelected?: (day: string) => boolean;
  /** Aralığın ortası: açık zemin. */
  dayInRange?: (day: string) => boolean;
  dayDisabled?: (day: string) => boolean;
  /** Satırın tamamı tek seçimdir: üzerine gelince hafta boyanır. */
  wholeWeek?: boolean;
  dayLabel: (dayAndMonth: string) => string;
  onPick: (day: string) => void;
}) {
  const [year, m] = month.split("-").map(Number);
  const first = new Date(Date.UTC(year, m - 1, 1));
  const lead = (first.getUTCDay() + 6) % 7;
  const count = new Date(Date.UTC(year, m, 0)).getUTCDate();
  const start = mondayOf(first);
  const weeks = Array.from({ length: Math.ceil((lead + count) / 7) }, (_, w) =>
    Array.from({ length: 7 }, (_, d) => addDaysIso(start, w * 7 + d)));
  const go = (y: number, monthNo: number) => onMonth(new Date(Date.UTC(y, monthNo - 1, 1)).toISOString().slice(0, 7));

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-1.5">
        <IconButton type="button" label="Önceki ay" onClick={() => go(year, m - 1)}><ChevronLeft /></IconButton>
        <Select aria-label="Ay" value={m} onChange={(e) => go(year, Number(e.target.value))}>
          {MONTHS.map((name, i) => <option key={name} value={i + 1}>{name}</option>)}
        </Select>
        <Select aria-label="Yıl" wrapperClassName="w-[5.25rem]! shrink-0 sm:w-28!" value={year} onChange={(e) => go(Number(e.target.value), m)}>
          {[...new Set([...years, year])].sort().map((y) => <option key={y} value={y}>{y}</option>)}
        </Select>
        <IconButton type="button" label="Sonraki ay" onClick={() => go(year, m + 1)}><ChevronRight /></IconButton>
      </div>
      <div>
        <div aria-hidden="true" className="grid grid-cols-7 pb-1 text-center text-xs text-faint">
          {DAYS.map((d) => <span key={d}>{d}</span>)}
        </div>
        <div className="space-y-0.5">
          {weeks.map((week) => (
            <div key={week[0]} className={cn("grid grid-cols-7 rounded-lg", weekSelected?.(week[0]) ? "bg-accent-soft" : wholeWeek && "hover:bg-subtle")}>
              {week.map((day) => {
                const selected = daySelected?.(day) ?? false;
                return (
                  <button
                    key={day}
                    type="button"
                    disabled={dayDisabled?.(day)}
                    onClick={() => onPick(day)}
                    aria-label={dayLabel(`${Number(day.slice(8, 10))} ${MONTHS[Number(day.slice(5, 7)) - 1]}`)}
                    aria-pressed={daySelected ? selected : undefined}
                    aria-current={day === today ? "date" : undefined}
                    className={cn(
                      "h-10 rounded-lg text-sm tabular-nums enabled:hover:ring-1 enabled:hover:ring-inset enabled:hover:ring-line-strong disabled:text-faint disabled:opacity-60",
                      day.slice(0, 7) === month ? "text-ink" : "text-faint",
                      dayInRange?.(day) && "rounded-none bg-accent-soft",
                      day === today && "font-semibold ring-1 ring-inset ring-accent",
                      selected && "bg-accent font-semibold text-ink",
                    )}
                  >
                    {Number(day.slice(8, 10))}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
