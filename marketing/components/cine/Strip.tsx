"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import clsx from "clsx";

// Yana kayan şerit: parmakla kayar, kaç parça olduğunu ve hangisinde olduğunu gösterir, okla da geçilir.
// JS yoksa şerit yine kayar; yalnız gösterge ilk parçada kalır.

export function useStrip<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [active, setActive] = useState(0);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let frame = 0;
    const read = () => {
      frame = 0;
      const items = Array.from(el.children) as HTMLElement[];
      const at = el.scrollLeft + items[0].offsetLeft;
      const end = el.scrollLeft + el.clientWidth >= el.scrollWidth - 4;
      let best = 0;
      items.forEach((item, k) => {
        if (Math.abs(item.offsetLeft - at) < Math.abs(items[best].offsetLeft - at)) best = k;
      });
      setActive(end && el.scrollLeft > 0 ? items.length - 1 : best);
    };
    const queue = () => {
      if (!frame) frame = requestAnimationFrame(read);
    };
    el.addEventListener("scroll", queue, { passive: true });
    window.addEventListener("resize", queue);
    return () => {
      cancelAnimationFrame(frame);
      el.removeEventListener("scroll", queue);
      window.removeEventListener("resize", queue);
    };
  }, []);

  const go = useCallback((k: number) => {
    const el = ref.current;
    const item = el?.children[k] as HTMLElement | undefined;
    if (!el || !item) return;
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollTo({ left: item.offsetLeft - (el.children[0] as HTMLElement).offsetLeft, behavior: calm ? "auto" : "smooth" });
  }, []);

  return { ref, active, go };
}

/** Şeridin göstergesi: parça başına bir çizgi ve iki ok. `dark` koyu sahne üstünde. */
export function StripNav({ count, active, go, label, dark = false, className }: { count: number; active: number; go: (k: number) => void; label: string; dark?: boolean; className?: string }) {
  const arrow = clsx(
    "flex size-11 items-center justify-center rounded-full border-2 transition-opacity disabled:opacity-30",
    dark ? "border-milk/40 text-milk" : "border-espresso text-espresso",
  );
  return (
    <div role="group" aria-label={label} className={clsx("flex items-center gap-4", className)}>
      <span aria-hidden="true" className="flex flex-1 gap-1">
        {Array.from({ length: count }, (_, k) => (
          <span key={k} className={clsx("relative h-1 flex-1 overflow-hidden rounded-full", dark ? "bg-milk/20" : "bg-line-strong")}>
            <span
              className={clsx("absolute inset-0 origin-left rounded-full transition-transform duration-300 ease-[var(--ease-out)] motion-reduce:transition-none", dark ? "bg-crema" : "bg-espresso")}
              style={{ transform: `scaleX(${k <= active ? 1 : 0})` }}
            />
          </span>
        ))}
      </span>
      <span className="sr-only" role="status">{`${count} parçanın ${active + 1}.`}</span>
      <span className="flex gap-2">
        <button type="button" aria-label="Önceki" disabled={active === 0} onClick={() => go(active - 1)} className={arrow}>
          <ArrowLeft className="size-5" aria-hidden="true" />
        </button>
        <button type="button" aria-label="Sonraki" disabled={active === count - 1} onClick={() => go(active + 1)} className={arrow}>
          <ArrowRight className="size-5" aria-hidden="true" />
        </button>
      </span>
    </div>
  );
}

/** Liste olarak şerit: dar ekranda kayar, `lg`'de sınıfların verdiği ızgaraya döner. */
export default function Strip({ count, label, className, children }: { count: number; label: string; className?: string; children: ReactNode }) {
  const { ref, active, go } = useStrip<HTMLUListElement>();
  return (
    <>
      <ul ref={ref} className={className}>
        {children}
      </ul>
      <StripNav count={count} active={active} go={go} label={label} className="mt-3 lg:hidden" />
    </>
  );
}
