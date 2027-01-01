"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

/**
 * Masaüstü ürün ekranını sütuna oturtur: sabit genişlikte çizip orantılı ölçekler.
 * `reserve` verilirse ekran yüksekliğinden o kadar pay bırakır (sabit sahnede taşmasın), `max` üst ölçektir.
 */
export default function Fit({ width = 900, max = 1, reserve, children }: { width?: number; max?: number; reserve?: number; children: ReactNode }) {
  const outer = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<{ s: number; h: number; x: number } | null>(null);

  useEffect(() => {
    const o = outer.current;
    const i = inner.current;
    if (!o || !i) return;
    const measure = () => {
      // Gizli ya da henüz ölçüsüz kutu hesaba girmez.
      if (!o.clientWidth || !i.offsetHeight) return;
      const room = reserve === undefined ? Infinity : Math.max(0, window.innerHeight - reserve) / i.offsetHeight;
      const s = Math.min(max, o.clientWidth / width, room);
      setBox({ s, h: i.offsetHeight * s, x: Math.max(0, (o.clientWidth - width * s) / 2) });
    };
    const ro = new ResizeObserver(measure);
    ro.observe(o);
    ro.observe(i);
    window.addEventListener("resize", measure);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [width, max, reserve]);

  return (
    <div ref={outer} className="relative w-full overflow-clip" style={{ height: box?.h }}>
      <div ref={inner} className="absolute left-0 top-0 origin-top-left" style={{ width, transform: `translateX(${box?.x ?? 0}px) scale(${box?.s ?? 0.6})` }}>
        {children}
      </div>
    </div>
  );
}
