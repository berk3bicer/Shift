"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Avatar, ButtonLink } from "@/components/ui";
import { breakClock, breakEndIso, countdownText, wallMs } from "@/lib/break-timer";
import { currentBreak } from "@/lib/clock-state";
import { cn } from "@/lib/cn";
import { formatTime } from "@/lib/date";
import type { ClockBreakDto, TimeClockDto } from "@/lib/types";
import { useRefreshEvery } from "@/lib/use-refresh-every";
import { useServerNow } from "@/lib/use-server-now";

const endOf = (b: ClockBreakDto) => wallMs(b.startTime!) + b.plannedMinutes * 60_000;

/** "Şu an" kartının içinde molada olanlar: kalan süre geri sayar, dolunca gecikme yukarı sayar. En çok geciken başta.
 *  Kimse molada değilken görünmez ama taze kalır: biri çıkınca kendiliğinden gelir. */
export default function BreakBoard({ people, serverNow }: { people: TimeClockDto[]; serverNow: string }) {
  useRefreshEvery(30_000);
  const now = useServerNow(serverNow);
  if (people.length === 0) return null;
  const rows = people.map((clock) => ({ clock, rest: currentBreak(clock)! })).sort((a, b) => endOf(a.rest) - endOf(b.rest));
  const late = now === null ? 0 : rows.filter(({ rest }) => rest.plannedMinutes > 0 && now >= endOf(rest) + 1000).length;

  return (
    <section className="border-b border-line">
      <div className="flex items-center justify-between gap-3 px-5 pb-1.5 pt-2.5 max-sm:px-4">
        <h3 className="text-sm font-semibold text-ink">
          {rows.length} kişi molada
          {late > 0 && <span className="text-danger-ink">, {late === rows.length && late === 1 ? "gecikti" : `${late} kişi gecikti`}</span>}
        </h3>
        <ButtonLink href="/timeclock?durum=molada" variant="ghost" size="sm" className="-mr-2.5 shrink-0" rightIcon={<ArrowRight />}>Puantaj</ButtonLink>
      </div>
      <ul className="grid gap-2 px-5 pb-4 max-sm:px-4 @min-[34rem]:grid-cols-2">
        {rows.map(({ clock, rest }) => <Resting key={rest.id} clock={clock} rest={rest} now={now} />)}
      </ul>
    </section>
  );
}

function Resting({ clock, rest, now }: { clock: TimeClockDto; rest: ClockBreakDto; now: number | null }) {
  const start = rest.startTime!;
  // Süresi olmayan molada kalan ya da gecikme yoktur, geçen süre yazar.
  const timed = rest.plannedMinutes > 0;
  const time = now === null ? null : breakClock(start, rest.plannedMinutes, now);
  const over = timed && !!time?.over && time.seconds > 0;
  const name = clock.userFullName ?? "";
  return (
    <li>
      <Link
        href={`/timeclock?kisi=${clock.userId}`}
        className={cn("block rounded-lg px-3 pb-2.5 pt-2 transition-colors", over ? "bg-danger-soft" : "bg-subtle hover:bg-ink/[0.06]")}
      >
        <span className="flex items-center gap-3">
          <Avatar name={name} size="sm" />
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-medium text-ink wrap-anywhere">{name}</span>
            <span className="block text-[13px] tabular-nums text-muted">
              {rest.typeName}, {formatTime(start)}{timed && `–${formatTime(breakEndIso(start, rest.plannedMinutes))}`}
            </span>
          </span>
          {/* Her saniye okunmaz; yanındaki sözcük durumu söyler. */}
          <span className={cn("shrink-0 text-right", !time && "invisible")}>
            <span className={cn("block text-xs leading-4", over ? "font-medium text-danger-ink" : "text-muted")}>{!timed ? "Geçen" : over ? "Gecikme" : "Kalan"}</span>
            <span role="timer" aria-live="off" className={cn("block text-lg font-semibold leading-6 tabular-nums", over ? "text-danger-ink" : "text-ink")}>
              {countdownText(time?.seconds ?? 0)}
            </span>
          </span>
        </span>
        {timed && (
          <span aria-hidden="true" className="mt-2 block h-1 overflow-hidden rounded-full bg-ink/10">
            <span
              className={cn("block h-full origin-left rounded-full transition-transform duration-500 ease-out motion-reduce:transition-none", over ? "bg-danger" : "bg-accent")}
              style={{ transform: `scaleX(${time?.done ?? 0})` }}
            />
          </span>
        )}
      </Link>
    </li>
  );
}
