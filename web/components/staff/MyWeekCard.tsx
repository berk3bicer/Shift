"use client";

import Link from "next/link";
import { useState, type CSSProperties, type ReactNode } from "react";
import { Check } from "lucide-react";
import { Card } from "@/components/ui";
import { cardFont } from "@/lib/card-font";
import { cn } from "@/lib/cn";
import { formatDayLong, formatDayRange, formatDayShort, formatTime, formatWeekdayShort } from "@/lib/date";
import { placeOnAxis, type DayAxis } from "@/lib/day-board";
import type { MyWeek } from "@/lib/my-weeks";
import { isLightTone, positionTone } from "@/lib/position-color";
import type { WeekShift } from "@/lib/shift-swap";
import { ShiftStatus } from "@/lib/types";

// Personelin bir haftası, takvim gibi: yan yana yedi gün, vardiya saatine göre yukarıda ya da aşağıda.
// Sabah mı akşam mı, hangi günler boş, bakınca belli olur. Kutuda yalnız başlama ve bitiş yazar;
// görev altta bir kez, sıra dışı durum (havuzda, not) altta günüyle yazılır. Biten vardiya soluktur.
// `pick` verilirse bloklar düğme olur: havuza bırakılacak ya da takas edilecek vardiya buradan seçilir.
export interface WeekPick<T extends WeekShift> {
  selectedId: string | null;
  onPick: (shift: T) => void;
  /** Seçilemeyen vardiyada neden; dokununca kartın altında yazar. */
  blockedReason?: (shift: T) => string | null;
}

export default function MyWeekCard<T extends WeekShift>({
  week,
  axis,
  title,
  today,
  now,
  pick,
  hrefOf,
  header,
  emptyText = "Henüz yayınlanan vardiyan yok.",
}: {
  week: MyWeek<T>;
  axis: DayAxis;
  title: string | null;
  today: string;
  now: string;
  pick?: WeekPick<T>;
  /** Verilirse bloklar bağlantı olur: vardiyanın sayfası. */
  hrefOf?: (shift: T) => string;
  /** Başlık satırının yerine geçer (hafta gezgini). */
  header?: ReactNode;
  emptyText?: string;
}) {
  const [reason, setReason] = useState<string | null>(null);
  const range = formatDayRange(week.start, week.end);
  const shifts = week.days.flatMap((d) => d.shifts);
  const jobs = [...new Map(shifts.map((s) => [s.positionName, positionTone(s.positionColor)]))];
  const notes = shifts.flatMap((s) => {
    const text = [s.status === ShiftStatus.UpForGrabs && "Havuzda", s.notes].filter(Boolean).join(", ");
    return text ? [{ id: s.id, day: (pick || hrefOf ? formatDayLong : formatDayShort)(s.startTime), text }] : [];
  });

  return (
    <Card className="overflow-hidden">
      {header ?? (
        <div className="flex items-baseline justify-between gap-3 px-4 pt-3.5">
          <h2 className="text-heading text-ink">{title ?? range}</h2>
          {title && <p className="text-[13px] tabular-nums text-muted">{range}</p>}
        </div>
      )}
      {!week.hasShifts && !week.days.some((d) => d.onLeave) ? (
        <p className="px-4 pb-4 pt-1 text-sm text-muted">{emptyText}</p>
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
                  {day.shifts.map((s) => {
                    const done = s.endTime.slice(0, 16) <= now;
                    if (!pick) return <Block key={s.id} shift={s} axis={axis} done={done} href={hrefOf?.(s)} />;
                    const blocked = pick.blockedReason?.(s) ?? null;
                    return (
                      <Block
                        key={s.id}
                        shift={s}
                        axis={axis}
                        done={done || blocked !== null}
                        selected={pick.selectedId === s.id}
                        onPress={() => {
                          setReason(blocked);
                          if (!blocked) pick.onPick(s);
                        }}
                      />
                    );
                  })}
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
      {pick && (
        <div role="status">
          {reason && <p className="border-t border-line px-4 py-2.5 text-[13px] text-ink-soft">{reason}</p>}
        </div>
      )}
    </Card>
  );
}

function Block({ shift, axis, done, href, selected, onPress }: { shift: WeekShift; axis: DayAxis; done: boolean; href?: string; selected?: boolean; onPress?: () => void }) {
  const tone = positionTone(shift.positionColor);
  const { left: top, width: height } = placeOnAxis(shift, axis);
  // Kısa vardiya iki saat satırı (seçilebilirde bir de tik) kadar yer tutar, kutunun altından taşmaz.
  const min = onPress || href ? "3.25rem" : "2.375rem";
  const style = { "--tone": tone, top: `min(${top}%, 100% - ${min})`, height: `${height}%` } as CSSProperties;
  const className = cn(
    cardFont,
    "absolute inset-x-0 flex flex-col items-center justify-between rounded-lg py-1 text-xs font-semibold leading-[15px] tabular-nums tracking-[-0.02em] max-[359px]:text-[11px]",
    onPress || href ? "min-h-[3.25rem]" : "min-h-[2.375rem]",
    done ? "bg-tone-past text-tone-ink" : isLightTone(tone) ? "bg-(--tone) text-ink" : "bg-tone-solid text-white",
  );

  const label = `${formatDayLong(shift.startTime)}, ${formatTime(shift.startTime)} ile ${formatTime(shift.endTime)}, ${shift.positionName}`;
  const press = "cursor-pointer transition-[scale] duration-150 ease-out active:scale-[0.97] motion-reduce:transition-none motion-reduce:active:scale-100";

  if (href) {
    return (
      <Link href={href} aria-label={label} style={style} className={cn(className, press)}>
        <span>{formatTime(shift.startTime)}</span>
        <span>{formatTime(shift.endTime)}</span>
      </Link>
    );
  }
  if (onPress) {
    return (
      <button
        type="button"
        aria-pressed={selected}
        aria-label={label}
        onClick={onPress}
        style={style}
        className={cn(
          className,
          press,
          selected && "z-10 ring-2 ring-ink ring-offset-1 ring-offset-surface",
        )}
      >
        <span>{formatTime(shift.startTime)}</span>
        {selected && <Check aria-hidden="true" className="size-3.5 stroke-[3]" />}
        <span>{formatTime(shift.endTime)}</span>
      </button>
    );
  }
  return (
    <span style={style} className={className}>
      <span>{formatTime(shift.startTime)}</span>
      <span className="sr-only">ile</span>
      <span>{formatTime(shift.endTime)}</span>
      <span className="sr-only">, {shift.positionName}</span>
    </span>
  );
}
