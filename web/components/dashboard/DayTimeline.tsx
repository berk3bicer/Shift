"use client";

import { useEffect, useState, type CSSProperties } from "react";
import Link from "next/link";
import { ArrowRight, ChevronRight } from "lucide-react";
import { ButtonLink, Card } from "@/components/ui";
import { cn } from "@/lib/cn";
import { formatTime, nowWallClock } from "@/lib/date";
import { buildDayTimeline, minuteOfDay, timelineStatus, timelineTicks, type TimelineBar } from "@/lib/day-timeline";
import { isLightTone, positionTone } from "@/lib/position-color";
import type { PositionDto, ShiftDto, StaffDto } from "@/lib/types";

const clock = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const hoursOf = (b: TimelineBar) => `${formatTime(b.shift.startTime)}–${formatTime(b.shift.endTime)}`;

// Günün kartı: başta şu an kim var ve sırada ne var, altında saat çizgisi. Çizginin geçen kısmı soluk,
// kalanı dolu; açık vardiya çerçeveli. Görev adı bir kez yazılır, saatler sağdadır. Dar kartta çizgi ismin altına iner.
export default function DayTimeline({ shifts, staff, positions, today, initialNow, tomorrow, canPlan }: {
  shifts: ShiftDto[];
  staff: StaffDto[];
  positions: PositionDto[];
  today: string;
  tomorrow: { text: string; href: string };
  canPlan: boolean; // eğitmen çizelgeyi açamaz, bağlantılar düz yazı olur
  /** Sunucunun okuduğu saat: ilk çizim iki tarafta aynı olsun. */
  initialNow: string;
}) {
  const [nowIso, setNowIso] = useState(initialNow);
  useEffect(() => {
    const timer = setInterval(() => setNowIso(nowWallClock()), 30_000);
    return () => clearInterval(timer);
  }, []);

  const now = minuteOfDay(nowIso, today);
  const day = buildDayTimeline({ shifts, staff, positions, today, now });
  const { title, next } = day ? timelineStatus(day.rows, now) : { title: "Bugün vardiya yok", next: null };

  return (
    <Card className="@container">
      <div className="px-5 pb-5 pt-[1.125rem]">
        <div className="flex items-start justify-between gap-4">
          <h2 className="min-w-0 text-title text-ink @max-[24rem]:text-lg">{title}</h2>
          {canPlan && (
            <ButtonLink href="/schedule" variant="ghost" size="sm" className="-mr-2.5 shrink-0" rightIcon={<ArrowRight />}>
              Çizelge
            </ButtonLink>
          )}
        </div>
        {next && (
          <p className="mt-0.5 text-sm text-muted">
            <span className="mr-1.5 font-medium tabular-nums text-ink">{clock(next.at)}</span>
            {next.text}
          </p>
        )}
      </div>
      {day && <Lines {...day} now={now} />}
      {!canPlan ? (
        <p className="border-t border-line px-5 py-3 text-[13px] text-muted"><span className="mr-1.5 font-medium text-ink">Yarın</span>{tomorrow.text}</p>
      ) : (
      <Link href={tomorrow.href} className="flex items-center justify-between gap-4 rounded-b-xl border-t border-line px-5 py-3 text-[13px] text-muted transition-colors hover:bg-subtle">
        <span><span className="mr-1.5 font-medium text-ink">Yarın</span>{tomorrow.text}</span>
        <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-faint" />
      </Link>
      )}
    </Card>
  );
}

function Lines({ from, to, rows, now }: NonNullable<ReturnType<typeof buildDayTimeline>> & { now: number }) {
  const span = to - from;
  const at = (m: number) => `${((Math.min(Math.max(m, from), to) - from) / span) * 100}%`;
  const showNow = now >= from && now <= to;
  const step = span > 18 * 60 ? 4 : 3;

  return (
    <div className="relative px-5 pb-5 [--name:9.5rem] [--role:4.75rem] [--time:5.75rem] @min-[34rem]:pt-7 @min-[44rem]:[--name:10.5rem] @min-[44rem]:[--role:5.5rem]">
      {/* Saatler ve "şu an": satırların arkasında, çizgi sütununun tamamı boyunca. */}
      <div
        aria-hidden="true"
        className="absolute inset-y-0 left-[calc(1.25rem+var(--role)+var(--name)+1.5rem)] right-[calc(1.25rem+var(--time)+0.75rem)] hidden text-xs leading-5 tabular-nums @min-[34rem]:block"
      >
        {Array.from({ length: Math.floor(span / 60 / step) + 1 }, (_, i) => (
          <span key={i} className="absolute bottom-5 top-6 w-px bg-line" style={{ left: at(from + i * step * 60) }} />
        ))}
        {/* Dar çizgide saatler seyrek yazılır, "şu an" etiketine değmesin. */}
        {[{ every: step * 2, gap: 0.24, className: "@min-[44rem]:hidden" }, { every: step, gap: 0.12, className: "hidden @min-[44rem]:inline" }].map(({ every, gap, className }) =>
          timelineTicks(from, to, every, now, gap).map((m) => (
            <span key={`${every}-${m}`} className={cn("absolute top-0 -translate-x-1/2 text-muted", className)} style={{ left: at(m) }}>{clock(m)}</span>
          )),
        )}
        {showNow && (
          <span className="absolute bottom-5 top-0 z-1 w-px bg-ink" style={{ left: at(now) }}>
            <span className="absolute left-1/2 top-0 -translate-x-1/2 rounded-md bg-ink px-1.5 font-medium text-white">{clock(now)}</span>
          </span>
        )}
      </div>

      <ul>
        {rows.map((row, i) => {
          const { position } = row.bars[0];
          const newGroup = position !== rows[i - 1]?.bars[0].position;
          const over = row.bars.every((b) => b.end <= now);
          const working = row.bars.some((b) => b.start <= now && now < b.end);
          return (
            <li
              key={row.key}
              className={cn(
                "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 py-1.5 text-[13px] leading-5",
                "@min-[34rem]:grid-cols-[var(--role)_var(--name)_minmax(0,1fr)_var(--time)]",
                newGroup && i > 0 && "pt-3.5",
              )}
            >
              {newGroup && <span className="wrap-anywhere text-muted @max-[34rem]:mb-0.5 @max-[34rem]:col-span-2">{position}</span>}
              <span
                className={cn(
                  "min-w-0 wrap-anywhere @min-[34rem]:col-start-2",
                  over || !row.name ? "text-muted" : "text-ink",
                  working && row.name && "font-medium",
                )}
              >
                {row.name ?? "Açık vardiya"}
              </span>
              <span className={cn("text-right tabular-nums @min-[34rem]:order-1", over ? "text-muted" : "text-ink")}>
                {row.bars.map((b) => (
                  <span key={b.shift.id} className="block whitespace-nowrap">
                    {hoursOf(b)}
                    {b.position !== position && <span className="block text-xs text-muted">{b.position}</span>}
                  </span>
                ))}
              </span>
              <span aria-hidden="true" className="relative h-2 @max-[34rem]:col-span-2 @max-[34rem]:mt-1 @max-[34rem]:rounded-full @max-[34rem]:bg-subtle @min-[34rem]:h-2.5">
                {row.bars.map((b) => (
                  <Bar key={b.shift.id} bar={b} left={at(b.start)} right={at(b.end)} now={at(now)} />
                ))}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function Bar({ bar, left, right, now }: { bar: TimelineBar; left: string; right: string; now: string }) {
  const inset = (from: string) => `inset(0 calc(100% - ${right}) 0 ${from} round 99px)`;
  const color = positionTone(bar.color);
  const tone = { "--tone": color } as CSSProperties;
  if (!bar.shift.userId) {
    return <span style={{ ...tone, left, right: `calc(100% - ${right})` }} className="absolute inset-y-0 rounded-full border-[1.5px] border-(--tone) bg-surface" />;
  }
  return (
    <span style={{ ...tone, clipPath: inset(left) }} className="absolute inset-0 bg-tone-past">
      <span className={cn("absolute inset-y-0 right-0", isLightTone(color) ? "bg-(--tone)" : "bg-tone-solid")} style={{ left: now }} />
    </span>
  );
}
