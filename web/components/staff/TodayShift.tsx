"use client";

import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import Link from "next/link";
import { ChevronRight, Clock } from "lucide-react";
import { ButtonLink } from "@/components/ui";
import { cn } from "@/lib/cn";
import { formatTime, nowWallClock, shiftDay } from "@/lib/date";
import { formatDuration } from "@/lib/format";
import { minuteOfDay } from "@/lib/day-timeline";
import { isLightTone, positionTone } from "@/lib/position-color";
import { ShiftStatus, type ShiftDto } from "@/lib/types";

// Personelin bugünkü vardiyası, görevinin renginde. Başlamadıysa ne kadar kaldığı, sürüyorsa çizgide
// nerede olduğu görünür. Giriş kaydı varsa durumu altta yazar; saat vardiyaya, giriş kayda aittir.
export default function TodayShift({ shift, checkedInAt, resting, initialNow }: {
  shift: ShiftDto;
  checkedInAt: string | null;
  resting?: ReactNode; // moladaysa kalan süre
  initialNow: string;
}) {
  const [now, setNow] = useState(initialNow);
  useEffect(() => {
    const timer = setInterval(() => setNow(nowWallClock()), 30_000);
    return () => clearInterval(timer);
  }, []);

  const day = shiftDay(shift.startTime);
  const [start, end, at] = [shift.startTime, shift.endTime, now].map((iso) => minuteOfDay(iso, day));
  const done = Math.min(Math.max((at - start) / (end - start), 0), 1);
  const status = at < start ? `${formatDuration(Math.ceil(start - at))} sonra başlıyor` : at < end ? `Bitmesine ${formatDuration(Math.ceil(end - at))} var` : "Vardiyan bitti";
  const tone = positionTone(shift.positionColor);
  const light = isLightTone(tone);

  return (
    <section
      aria-labelledby="bugunku-vardiya"
      style={{ "--tone": tone } as CSSProperties}
      className={cn("rounded-2xl p-5 shadow-raised", light ? "bg-(--tone) text-ink" : "bg-tone-solid text-white")}
    >
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <h2 id="bugunku-vardiya" className="font-medium">Bugünkü vardiyan, {shift.positionName}</h2>
        <Link href={`/today/shifts/${shift.id}`} className="-my-3 -mr-1.5 inline-flex shrink-0 min-h-11 items-center gap-1 font-medium" aria-label="Bugünkü vardiyanı aç: kimlerle, hangi işler">
          Aç
          <ChevronRight aria-hidden="true" className="size-4" />
        </Link>
      </div>
      <p className="mt-2 whitespace-nowrap text-[clamp(1.875rem,10.5vw,2.625rem)] font-semibold leading-none tracking-[-0.035em] tabular-nums">
        {formatTime(shift.startTime)}–{formatTime(shift.endTime)}
      </p>
      <div aria-hidden="true" className={cn("mt-5 h-1.5 overflow-hidden rounded-full", light ? "bg-ink/20" : "bg-white/25")}>
        <div className={cn("h-full rounded-full", light ? "bg-ink" : "bg-white")} style={{ width: `${done * 100}%` }} />
      </div>
      <p className="mt-2 flex flex-wrap justify-between gap-x-3 text-[13px] tabular-nums">
        <span>{status}</span>
        {resting ?? (checkedInAt && <span className="font-medium">İçeridesin, giriş {formatTime(checkedInAt)}</span>)}
      </p>
      {shift.status === ShiftStatus.UpForGrabs && <p className="mt-1 text-[13px]">Havuzda, alan olana kadar vardiya senin.</p>}
      <ButtonLink href="/today/clock" size="lg" fullWidth variant="secondary" className="mt-4 border-transparent!" leftIcon={<Clock />}>
        Giriş / çıkış yap
      </ButtonLink>
    </section>
  );
}
