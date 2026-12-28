"use client";

import { breakClock, breakEndIso, countdownText } from "@/lib/break-timer";
import { atTime, overText } from "@/lib/clock-state";
import { cn } from "@/lib/cn";
import { useServerNow } from "@/lib/use-server-now";
import type { ClockBreakDto } from "@/lib/types";

// Giriş / Çıkış kartının koyu yüzünde kalan mola süresi. Dolunca durmaz, geçen süreyi sayar.
export function BreakCountdown({ rest, serverNow }: { rest: ClockBreakDto; serverNow: string }) {
  const now = useServerNow(serverNow);
  const start = rest.startTime!;
  const clock = now === null ? null : breakClock(start, rest.plannedMinutes, now);
  const end = breakEndIso(start, rest.plannedMinutes);
  const text = clock ? countdownText(clock.seconds) : countdownText(rest.plannedMinutes * 60);

  return (
    <div className={cn("space-y-3", !clock && "invisible")}>
      {/* Her saniye okunmaz; dolunca aşağıdaki durum bir kez duyurur. */}
      <p role="timer" aria-live="off" aria-label={clock?.over ? "Süre dolduktan sonra geçen" : "Molanın kalan süresi"} className="text-center">
        <span
          className={cn(
            "block font-semibold leading-none tabular-nums",
            text.length > 5 ? "text-[clamp(3rem,16vw,4.5rem)]" : "text-[clamp(4rem,22vw,5.5rem)]",
            (clock?.over || clock?.last) && "text-accent-soft",
          )}
        >
          {text}
        </span>
      </p>
      <p className={cn("text-center text-sm tabular-nums", clock?.over && "font-medium text-accent-soft")}>
        {clock?.over ? overText(clock.seconds) : "kaldı"}
      </p>
      <p role="status" className="sr-only">{clock?.over ? "Mola süren doldu." : ""}</p>
      <div>
        <div aria-hidden="true" className="h-2 overflow-hidden rounded-[3px] bg-espresso-line">
          <span className="block h-full origin-left bg-accent transition-transform duration-500 ease-out motion-reduce:transition-none" style={{ transform: `scaleX(${clock?.done ?? 0})` }} />
        </div>
        <p className="mt-2 text-center text-[13px] tabular-nums text-latte">
          {atTime(start)} başladı, {atTime(end)} {clock?.over ? "bitti" : "bitiyor"}
        </p>
      </div>
    </div>
  );
}

// Bugün ekranındaki küçük satır.
export function BreakLeft({ rest, serverNow }: { rest: ClockBreakDto; serverNow: string }) {
  const now = useServerNow(serverNow);
  const clock = now === null ? null : breakClock(rest.startTime!, rest.plannedMinutes, now);
  return (
    <span className="font-medium tabular-nums">
      {!clock ? "Moladasın" : clock.over ? `Moladasın. ${overText(clock.seconds)}` : `Moladasın, ${countdownText(clock.seconds)} kaldı`}
    </span>
  );
}
