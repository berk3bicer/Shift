import type { CSSProperties } from "react";
import { Card } from "@/components/ui";
import { cardFont } from "@/lib/card-font";
import { cn } from "@/lib/cn";
import { formatDayLong, formatDayRange, formatDayShort, formatTime, formatWeekdayShort } from "@/lib/date";
import { placeOnAxis, type DayAxis } from "@/lib/day-board";
import type { MyWeek } from "@/lib/my-weeks";
import { isLightTone, positionTone } from "@/lib/position-color";
import { ShiftStatus, type ShiftDto } from "@/lib/types";

// Personelin bir haftası, takvim gibi: yan yana yedi gün, vardiya saatine göre yukarıda ya da aşağıda.
// Sabah mı akşam mı, hangi günler boş, bakınca belli olur. Kutuda yalnız başlama ve bitiş yazar;
// görev altta bir kez, sıra dışı durum (havuzda, not) altta günüyle yazılır. Biten vardiya soluktur.
export default function MyWeekCard({ week, axis, title, today, now }: { week: MyWeek; axis: DayAxis; title: string | null; today: string; now: string }) {
  const range = formatDayRange(week.start, week.end);
  const shifts = week.days.flatMap((d) => d.shifts);
  const jobs = [...new Map(shifts.map((s) => [s.positionName, positionTone(s.positionColor)]))];
  const notes = shifts.flatMap((s) => {
    const text = [s.status === ShiftStatus.UpForGrabs && "Havuzda", s.notes].filter(Boolean).join(", ");
    return text ? [{ id: s.id, day: formatDayShort(s.startTime), text }] : [];
  });

  return (
    <Card className="overflow-hidden">
      <div className="flex items-baseline justify-between gap-3 px-4 pt-3.5">
        <h2 className="text-heading text-ink">{title ?? range}</h2>
        {title && <p className="text-[13px] tabular-nums text-muted">{range}</p>}
      </div>
      {!week.hasShifts && !week.days.some((d) => d.onLeave) ? (
        <p className="px-4 pb-4 pt-1 text-sm text-muted">Henüz yayınlanan vardiyan yok.</p>
      ) : (
        <>
          <ul className="grid grid-cols-7 px-2 pb-2 pt-3">
            {week.days.map((day) => (
              <li key={day.iso} aria-current={day.iso === today ? "date" : undefined} className="flex min-w-0 flex-col items-center px-0.5">
                <span className="sr-only">
                  {formatDayLong(day.iso)}
                  {day.iso === today && ", bugün"}
                </span>
                <span aria-hidden="true" className={cn("text-xs", day.iso === today ? "font-semibold text-ink" : "text-muted")}>{formatWeekdayShort(day.iso)}</span>
                <span
                  aria-hidden="true"
                  className={cn(
                    "mt-0.5 flex size-8 items-center justify-center rounded-full text-[15px] font-semibold tabular-nums",
                    day.iso === today ? "bg-primary text-on-primary" : "text-ink",
                  )}
                >
                  {Number(day.iso.slice(8, 10))}
                </span>
                <div className="relative mt-2 h-48 w-full rounded-lg bg-subtle">
                  {day.shifts.map((s) => <Block key={s.id} shift={s} axis={axis} done={s.endTime.slice(0, 16) <= now} />)}
                  {day.shifts.length === 0 && (
                    <span className={cn("absolute inset-0 flex items-center justify-center text-xs", day.onLeave ? "rounded-lg bg-accent-soft font-medium text-accent-ink" : "sr-only")}>
                      {day.onLeave ? "İzinli" : "Boş"}
                    </span>
                  )}
                </div>
              </li>
            ))}
          </ul>
          <div className="space-y-1 px-4 pb-3.5 pt-1 text-[13px]">
            {jobs.length > 0 && (
              <p className="flex flex-wrap gap-x-4 gap-y-1 text-ink-soft">
                {jobs.map(([name, tone]) => (
                  <span key={name} className="flex items-center gap-1.5">
                    <span aria-hidden="true" style={{ backgroundColor: tone }} className="size-2 rounded-full" />
                    {name}
                  </span>
                ))}
              </p>
            )}
            {notes.map((n) => (
              <p key={n.id} className="text-muted">
                <span className="mr-1.5 font-medium text-ink">{n.day}</span>
                {n.text}
              </p>
            ))}
          </div>
        </>
      )}
    </Card>
  );
}

function Block({ shift, axis, done }: { shift: ShiftDto; axis: DayAxis; done: boolean }) {
  const tone = positionTone(shift.positionColor);
  const { left: top, width: height } = placeOnAxis(shift, axis);
  return (
    <span
      // Kısa vardiya iki saat satırı kadar yer tutar, kutunun altından taşmaz.
      style={{ "--tone": tone, top: `min(${top}%, 100% - 2.375rem)`, height: `${height}%` } as CSSProperties}
      className={cn(
        cardFont,
        "absolute inset-x-0 flex min-h-[2.375rem] flex-col items-center justify-between rounded-lg py-1 text-xs font-semibold leading-[15px] tabular-nums tracking-[-0.02em] max-[359px]:text-[11px]",
        done ? "bg-tone-past text-tone-ink" : isLightTone(tone) ? "bg-(--tone) text-ink" : "bg-tone-solid text-white",
      )}
    >
      <span>{formatTime(shift.startTime)}</span>
      <span className="sr-only">ile</span>
      <span>{formatTime(shift.endTime)}</span>
      <span className="sr-only">, {shift.positionName}</span>
    </span>
  );
}
