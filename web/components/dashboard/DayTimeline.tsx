"use client";

import { useEffect, useState, type CSSProperties } from "react";
import Link from "next/link";
import { ArrowRight, ChevronDown, ChevronRight } from "lucide-react";
import { Avatar, Card, SegmentedControl } from "@/components/ui";
import { cn } from "@/lib/cn";
import { formatTime, nowWallClock } from "@/lib/date";
import { minuteOfDay, splitDay, timelineStatus, timelineTicks, workingNow, type TimelineBar, type TimelineRow } from "@/lib/day-timeline";
import { isLightTone, positionTone } from "@/lib/position-color";
import { useShowMore } from "@/lib/use-show-more";
import type { PositionDto, ShiftDto, StaffDto, TimeClockDto } from "@/lib/types";
import BreakBoard from "./BreakBoard";
import WorkingNow from "./WorkingNow";

const clock = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const hoursOf = (b: TimelineBar) => `${formatTime(b.shift.startTime)}–${formatTime(b.shift.endTime)}`;
const FACES = 6;
const CROWD = 8; // günün bundan uzun listesi yan yana kişilerle açılır, saat çizgisi ikinci görünümdür
const ROWS_PHONE = 4;

// Günün kartı. Koyu bantta şu an kaç kişi var ve sırada ne var, altında molada olanlar, sonra saat çizgisi: bloklar çizelgedeki
// görev renginde, geçen kısım soluk, açık vardiya çerçeveli. Taslaklar ayrı bölümde, başlıkta sayılmaz.
export default function DayTimeline({ shifts, staff, positions, today, initialNow, tomorrow, canPlan, resting, noShows }: {
  shifts: ShiftDto[];
  staff: StaffDto[];
  positions: PositionDto[];
  today: string;
  tomorrow: { text: string; href: string };
  canPlan: boolean; // eğitmen çizelgeyi açamaz, bağlantılar düz yazı olur
  resting: { people: TimeClockDto[]; inside: string[]; serverNow: string } | null; // null: puantajı görme yetkim yok
  noShows: string[];
  /** Sunucunun okuduğu saat: ilk çizim iki tarafta aynı olsun. */
  initialNow: string;
}) {
  const [view, setView] = useState<"now" | "day">("now");
  const [nowIso, setNowIso] = useState(initialNow);
  useEffect(() => {
    const timer = setInterval(() => setNowIso(nowWallClock()), 30_000);
    return () => clearInterval(timer);
  }, []);

  const now = minuteOfDay(nowIso, today);
  const day = splitDay({ shifts, staff, positions, today, now });
  const draftCount = day?.drafts.reduce((n, r) => n + r.bars.length, 0) ?? 0;
  const live = !!day && day.rows.length > 0;
  // Puantajı göremeyende ve kullanmayan şubede kimse "giriş yapmadı" sayılmaz. Girişi açık olan adaşı elenir.
  const absent = (r: TimelineRow) => !!resting && noShows.includes(r.name!) && !resting.inside.includes(r.bars[0].shift.userId!);
  const { title, next } = live ? timelineStatus(day.rows, now, absent) : { title: draftCount > 0 ? "Bugünün planı yayınlanmadı" : "Bugün vardiya yok", next: null };
  const working = live ? workingNow(day.rows, now) : [];
  const crowded = live && working.length > 0 && day.rows.length > CROWD;
  const onBreak = new Set(resting?.people.map((c) => c.userId));

  return (
    <Card className="@container overflow-hidden">
      <div className="on-dark bg-espresso px-5 pb-[1.125rem] pt-4 text-on-primary">
        <div className="flex items-start justify-between gap-4">
          <h2 className="min-w-0 text-title @max-[24rem]:text-lg">{title}</h2>
          {canPlan && (
            <Link href="/schedule" className="-mr-2 -mt-0.5 inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg px-2 text-[13px] font-medium text-crema transition-colors hover:bg-espresso-line hover:text-on-primary touch:h-11">
              Çizelge
              <ArrowRight aria-hidden="true" className="size-4" />
            </Link>
          )}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <p className="text-sm text-crema">
            {next ? (
              <>
                <span className="mr-1.5 font-semibold tabular-nums text-on-primary">{clock(next.at)}</span>
                {next.text}
              </>
            ) : draftCount > 0 && !live ? (
              `${draftCount} taslak var, ekip henüz görmüyor`
            ) : null}
          </p>
          {crowded ? (
            <SegmentedControl
              label="Görünüm"
              className="bg-canvas! [--focus:var(--color-ink)]"
              value={view}
              onChange={setView}
              options={[{ value: "now", label: "Şu an" }, { value: "day", label: "Bütün gün" }]}
            />
          ) : working.length > 0 && (
            <ul aria-label="Şu an vardiyada" className="flex -space-x-0.5">
              {working.slice(0, FACES).map((r) => (
                <li key={r.key} title={r.name!}>
                  <Avatar name={r.name} size="md" className="ring-2 ring-espresso" />
                  <span className="sr-only">{r.name}</span>
                </li>
              ))}
              {working.length > FACES && (
                <li className="flex size-8 items-center justify-center rounded-full bg-espresso-line text-xs font-semibold tabular-nums ring-2 ring-espresso">+{working.length - FACES}</li>
              )}
            </ul>
          )}
        </div>
      </div>
      {resting && <BreakBoard people={resting.people} serverNow={resting.serverNow} />}
      {crowded && view === "now" ? (
        // Molada olan yukarıda sayacıyla duruyor, burada bir daha yazmaz. Gelmeyenler addan bulunur.
        <WorkingNow rows={working.filter((r) => !onBreak.has(r.bars[0].shift.userId!))} now={now} missing={absent} />
      ) : day && <Lines {...day} live={live} now={now} />}
      {!canPlan ? (
        <p className="border-t border-line bg-subtle px-5 py-3 text-[13px] text-muted"><span className="mr-1.5 font-medium text-ink">Yarın</span>{tomorrow.text}</p>
      ) : (
        <Link href={tomorrow.href} className="flex items-center justify-between gap-4 border-t border-line bg-subtle px-5 py-3 text-[13px] text-muted -outline-offset-2! transition-colors hover:bg-ink/[0.06]">
          <span><span className="mr-1.5 font-medium text-ink">Yarın</span>{tomorrow.text}</span>
          <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-faint" />
        </Link>
      )}
    </Card>
  );
}

function Lines({ from, to, rows, drafts, live, now }: NonNullable<ReturnType<typeof splitDay>> & { live: boolean; now: number }) {
  const span = to - from;
  const at = (m: number) => `${((Math.min(Math.max(m, from), to) - from) / span) * 100}%`;
  const showNow = now >= from && now <= to;
  const step = span > 18 * 60 ? 4 : 3;
  const { open, box, reveal } = useShowMore();
  // Uzun gün sayfayı uzatmasın: ilk satırlar görünür, kalanı düğmeyle açılır (telefonda daha az).
  const hide = (i: number) => (open ? undefined : cn(i >= ROWS_PHONE && "max-sm:hidden", i >= CROWD && "sm:hidden"));
  const list = (items: TimelineRow[], draft: boolean, offset: number) => (
    <ul>{items.map((row, i) => <Row key={row.key} className={hide(offset + i)} row={row} before={items[i - 1]} draft={draft} at={at} now={now} />)}</ul>
  );
  const total = (live ? rows.length : 0) + drafts.length;

  return (
    <div ref={box} className="relative px-5 pb-4 pt-3 [--name:11.5rem] [--role:4.75rem] [--time:5.75rem] @min-[34rem]:pt-11 @min-[44rem]:[--name:12.5rem] @min-[44rem]:[--role:5.5rem]">
      {/* Saatler ve "şu an": satırların arkasında, çizgi sütununun tamamı boyunca. */}
      <div
        aria-hidden="true"
        className="absolute inset-y-0 left-[calc(1.25rem+var(--role)+var(--name)+1.5rem)] right-[calc(1.25rem+var(--time)+0.75rem)] top-4 hidden text-xs leading-5 tabular-nums @min-[34rem]:block"
      >
        {Array.from({ length: Math.floor(span / 60 / step) + 1 }, (_, i) => (
          <span key={i} className="absolute bottom-4 top-6 w-px bg-line" style={{ left: at(from + i * step * 60) }} />
        ))}
        {/* Dar çizgide saatler seyrek yazılır, "şu an" etiketine değmesin. */}
        {[{ every: step * 2, gap: 0.24, className: "@min-[44rem]:hidden" }, { every: step, gap: 0.14, className: "hidden @min-[44rem]:inline" }].map(({ every, gap, className }) =>
          timelineTicks(from, to, every, now, gap).map((m) => (
            <span key={`${every}-${m}`} className={cn("absolute top-0 -translate-x-1/2 text-muted", className)} style={{ left: at(m) }}>{clock(m)}</span>
          )),
        )}
        {showNow && (
          <span className="absolute bottom-4 top-0 z-1 w-px bg-ink" style={{ left: at(now) }}>
            <span className="absolute left-1/2 top-0 -translate-x-1/2 rounded-md bg-ink px-1.5 font-medium text-white">{clock(now)}</span>
          </span>
        )}
      </div>

      {live && list(rows, false, 0)}
      {drafts.length > 0 && (
        <>
          {live && (
            <h3 className={cn("relative z-2 mb-1 mt-3 border-t border-line bg-surface pt-3 text-[13px] font-semibold text-ink", hide(rows.length))}>
              Taslak <span className="font-normal text-muted">Ekip henüz görmüyor</span>
            </h3>
          )}
          {list(drafts, true, live ? rows.length : 0)}
        </>
      )}
      {!open && total > ROWS_PHONE && (
        <button
          type="button"
          onClick={reveal}
          className={cn("relative z-2 -mb-2 mt-1 flex h-10 w-full items-center gap-2 bg-surface text-[13px] font-medium text-muted transition-colors hover:text-ink", total <= CROWD && "sm:hidden")}
        >
          <ChevronDown aria-hidden="true" className="size-4" />
          <span className="sm:hidden">{total - ROWS_PHONE} vardiya daha</span>
          <span className="max-sm:hidden">{total - CROWD} vardiya daha</span>
        </button>
      )}
    </div>
  );
}

function Row({ row, before, draft, at, now, className }: { className?: string; row: TimelineRow; before: TimelineRow | undefined; draft: boolean; at: (m: number) => string; now: number }) {
  const { position, color } = row.bars[0];
  const newGroup = position !== before?.bars[0].position;
  const over = row.bars.every((b) => b.end <= now);
  const working = !draft && row.bars.some((b) => b.start <= now && now < b.end);
  return (
    <li
      style={{ "--tone": positionTone(color) } as CSSProperties}
      className={cn(
        "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 py-1 text-[13px] leading-5 @max-[34rem]:py-1.5",
        "@min-[34rem]:grid-cols-[var(--role)_var(--name)_minmax(0,1fr)_var(--time)]",
        newGroup && before && "pt-3!",
        className,
      )}
    >
      {newGroup && <span className="wrap-anywhere font-medium text-tone-ink @max-[34rem]:mb-1 @max-[34rem]:col-span-2">{position}</span>}
      <span
        className={cn(
          "flex min-w-0 items-center gap-2.5 @min-[34rem]:col-start-2",
          over || !row.name ? "text-muted" : "text-ink",
          working && row.name && "font-semibold",
        )}
      >
        {row.name ? <Avatar name={row.name} size="sm" toned /> : <span aria-hidden="true" className="size-7 shrink-0 rounded-full border-[1.5px] border-(--tone)" />}
        <span className="min-w-0 wrap-anywhere">{row.name ?? "Açık vardiya"}</span>
      </span>
      <span className={cn("text-right tabular-nums @min-[34rem]:order-1", over ? "text-muted" : "text-ink")}>
        {row.bars.map((b) => (
          <span key={b.shift.id} className="block whitespace-nowrap">
            {hoursOf(b)}
            {b.position !== position && <span className="block text-xs text-muted">{b.position}</span>}
          </span>
        ))}
      </span>
      <span aria-hidden="true" className="relative h-2.5 @max-[34rem]:col-span-2 @max-[34rem]:mt-1.5 @max-[34rem]:rounded-[4px] @max-[34rem]:bg-subtle @min-[34rem]:h-5">
        {row.bars.map((b) => (
          <Bar key={b.shift.id} bar={b} draft={draft} left={at(b.start)} right={at(b.end)} now={at(now)} />
        ))}
      </span>
    </li>
  );
}

function Bar({ bar, draft, left, right, now }: { bar: TimelineBar; draft: boolean; left: string; right: string; now: string }) {
  const color = positionTone(bar.color);
  const tone = { "--tone": color } as CSSProperties;
  if (!bar.shift.userId) {
    return <span style={{ ...tone, left, right: `calc(100% - ${right})` }} className="absolute inset-y-0 rounded-[5px] border-[1.5px] border-(--tone) bg-surface" />;
  }
  return (
    <span style={{ ...tone, clipPath: `inset(0 calc(100% - ${right}) 0 ${left} round 5px)` }} className="absolute inset-0 bg-tone-past">
      {!draft && <span className={cn("absolute inset-y-0 right-0", isLightTone(color) ? "bg-(--tone)" : "bg-tone-solid")} style={{ left: now }} />}
    </span>
  );
}
