"use client";

import { useEffect, useRef, type ReactNode } from "react";

// "Bir kafe günü" bölümünün tek kaydırma anı (taste-skill moment, emil-design-eng):
// zaman çizgisi kaydırdıkça crema ile dolar, çizgi bir saate ulaştığında o saatin noktası
// yanar. Yalnız bu bölümün içinde, yalnız transform/renk; pasif dinleyici + rAF.
// JS yoksa ya da reduced-motion açıksa her şey bitmiş hâlinde (dolu çizgi) durur.
export default function DayProgress({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLOListElement>(null);

  useEffect(() => {
    const ol = ref.current;
    if (!ol) return;
    const items = [...ol.querySelectorAll<HTMLElement>(":scope > li")];
    const reduce = matchMedia("(prefers-reduced-motion: reduce)");
    let raf = 0;

    const paint = () => {
      raf = 0;
      if (reduce.matches) {
        items.forEach((li) => li.style.setProperty("--f", "1"));
        ol.dataset.live = "false";
        return;
      }
      ol.dataset.live = "true";
      const anchor = innerHeight * 0.5; // çizginin ucu ekranın ortasında: okunan saat yanmış olur
      for (const li of items) {
        const r = li.getBoundingClientRect();
        const f = Math.min(1, Math.max(0, (anchor - r.top) / Math.max(1, r.height)));
        li.style.setProperty("--f", f.toFixed(3));
        li.toggleAttribute("data-lit", f > 0);
      }
    };
    const schedule = () => {
      if (!raf) raf = requestAnimationFrame(paint);
    };

    paint();
    addEventListener("scroll", schedule, { passive: true });
    addEventListener("resize", schedule);
    reduce.addEventListener("change", schedule);
    return () => {
      cancelAnimationFrame(raf);
      removeEventListener("scroll", schedule);
      removeEventListener("resize", schedule);
      reduce.removeEventListener("change", schedule);
    };
  }, []);

  return (
    <ol ref={ref} className="day-progress mt-16 [&>li:last-child>div:last-child]:pb-0">
      {children}
    </ol>
  );
}
