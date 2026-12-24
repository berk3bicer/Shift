import type { CSSProperties } from "react";
import { cn } from "@/lib/cn";

const wrap = (n: number, size: number) => ((n % size) + size) % size;

// Bir hane: dönen silindir. at(0) görünen rakam, at(-1) üstündeki, at(1) altındaki.
// Rakam değişince silindir yeniden kurulur ve bir adım geriden döner: başlangıç karesi eski
// görüntüyle aynıdır, bu yüzden ek yeri görünmez.
function Drum({ at }: { at: (step: number) => number }) {
  return (
    <span className="ui-drum">
      <span key={at(0)} className="ui-drum-reel">
        {[-2, -1, 0, 1].map((step) => (
          <span key={step} style={{ "--step": step } as CSSProperties}>
            {at(step)}
          </span>
        ))}
      </span>
    </span>
  );
}

// Shiftle'ın saati: kayda yazılacak saat her yerde bununla görünür (şube ekranı, personelin
// Giriş / Çıkış ekranı, "Kodu okutamıyorum"). Büyüklüğü yazı boyundan gelir. time: "HH:mm" ya da "HH:mm:ss".
export default function RollingClock({ time, className }: { time: string; className?: string }) {
  const [h, m, s] = time.split(":").map(Number);
  const sixty = (n: number) => (
    <>
      <Drum at={(step) => wrap(Math.floor(n / 10) + step, 6)} />
      <Drum at={(step) => wrap(n + step, 10)} />
    </>
  );
  return (
    <time dateTime={time} className={cn("flex w-fit items-center font-semibold leading-none tracking-normal tabular-nums", className)}>
      <span className="sr-only">{time.slice(0, 5)}</span>
      <span aria-hidden="true" className="flex items-center">
        <Drum at={(step) => wrap(Math.floor(h / 10) + step, 3)} />
        <Drum at={(step) => wrap(h + step, 24) % 10} />
        <span className="ui-drum-colon" />
        {sixty(m)}
        {s !== undefined && <span className="ml-[0.35em] flex items-center text-[0.42em] font-medium opacity-70">{sixty(s)}</span>}
      </span>
    </time>
  );
}
