"use client";

import { useEffect, useRef } from "react";

/** Koyu sahnenin canlı zemini: yavaş dolaşan sıcak ışıklar ve imleci izleyen bir spot. Dekoratif. */
export default function Glow() {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    const host = el?.parentElement;
    if (!el || !host || !matchMedia("(pointer: fine) and (prefers-reduced-motion: no-preference)").matches) return;
    const move = (e: PointerEvent) => {
      const r = host.getBoundingClientRect();
      el.style.setProperty("--mx", `${e.clientX - r.left}px`);
      el.style.setProperty("--my", `${e.clientY - r.top}px`);
    };
    host.addEventListener("pointermove", move);
    return () => host.removeEventListener("pointermove", move);
  }, []);

  return (
    <div ref={ref} aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      <span className="glow glow-a" />
      <span className="glow glow-b" />
      <span className="glow glow-c" />
      <span className="glow-spot" />
      <span className="stage-grid" />
    </div>
  );
}
