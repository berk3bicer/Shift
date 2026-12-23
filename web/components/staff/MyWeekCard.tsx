import type { CSSProperties } from "react";
import { Card } from "@/components/ui";
import { cardFont } from "@/lib/card-font";
import { cn } from "@/lib/cn";
import { formatDayLong, formatDayRange, formatTime, formatWeekdayShort } from "@/lib/date";
import type { MyWeek } from "@/lib/my-weeks";
import { isLightTone, positionTone } from "@/lib/position-color";
import { ShiftStatus, type ShiftDto } from "@/lib/types";

// Personelin bir haftası: her gün tek satır, vardiya görevin renginde. Biten vardiya soluk.
export default function MyWeekCard({ week, title, today, now }: { week: MyWeek; title: string | null; today: string; now: string }) {
  const range = formatDayRange(week.start, week.end);
  return (
    <Card className="overflow-hidden">
      <div className="flex items-baseline justify-between gap-3 px-4 pb-2 pt-3.5">
        <h2 className="text-heading text-ink">{title ?? range}</h2>
        {title && <p className="text-[13px] tabular-nums text-muted">{range}</p>}
      </div>
      {!week.hasShifts && !week.days.some((d) => d.onLeave) ? (
        <p className="px-4 pb-4 text-sm text-muted">Henüz yayınlanan vardiyan yok.</p>
      ) : (
        <ul className="pb-2">
          {week.days.map((day) => (
            <li key={day.iso} aria-current={day.iso === today ? "date" : undefined} className={cn("flex gap-2 px-4 py-1", day.iso === today && "bg-accent-soft")}>
              <span className="flex h-10 w-16 shrink-0 items-baseline gap-1.5 leading-10">
                <span className="sr-only">{formatDayLong(day.iso)}{day.iso === today && ", bugün"}</span>
                <span aria-hidden="true" className="w-6 text-base font-semibold tabular-nums text-ink">{Number(day.iso.slice(8, 10))}</span>
                <span aria-hidden="true" className="text-[13px] text-muted">{formatWeekdayShort(day.iso)}</span>
              </span>
              {day.shifts.length > 0 ? (
                <ul className="min-w-0 flex-1 space-y-1">
                  {day.shifts.map((s) => <ShiftRow key={s.id} shift={s} done={s.endTime.slice(0, 16) <= now} />)}
                </ul>
              ) : (
                <span className="px-3 text-[13px] leading-10 text-muted">{day.onLeave ? "İzinli" : "Boş"}</span>
              )}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function ShiftRow({ shift, done }: { shift: ShiftDto; done: boolean }) {
  const tone = positionTone(shift.positionColor);
  const note = [shift.status === ShiftStatus.UpForGrabs && "Havuzda", shift.notes].filter(Boolean).join(" · ");
  return (
    <li
      style={{ "--tone": tone } as CSSProperties}
      className={cn(
        cardFont,
        "flex min-h-10 flex-wrap items-center justify-between gap-x-3 rounded-md px-3 py-2",
        done ? "bg-tone-soft text-tone-ink" : isLightTone(tone) ? "bg-(--tone) text-ink" : "bg-tone-solid text-white",
      )}
    >
      <span className="whitespace-nowrap text-[15px] font-semibold leading-6 tabular-nums">
        {formatTime(shift.startTime)}–{formatTime(shift.endTime)}
      </span>
      <span className="text-[13px] leading-6 wrap-anywhere">{shift.positionName}</span>
      {note && <span className="w-full text-[13px] leading-[18px] wrap-anywhere">{note}</span>}
    </li>
  );
}
