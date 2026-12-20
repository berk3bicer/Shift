"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

/** Masaüstü ürün ekranını dar sütuna sığdırır: sabit genişlikte çizip orantılı küçültür. */
export default function Fit({ width = 900, children }: { width?: number; children: ReactNode }) {
  const outer = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<{ s: number; h: number } | null>(null);

  useEffect(() => {
    const o = outer.current;
    const i = inner.current;
    if (!o || !i) return;
    const ro = new ResizeObserver(() => {
      const s = Math.min(1, o.clientWidth / width);
      setBox({ s, h: i.offsetHeight * s });
    });
    ro.observe(o);
    ro.observe(i);
    return () => ro.disconnect();
  }, [width]);

  return (
    <div ref={outer} className="relative w-full overflow-clip" style={{ height: box?.h }}>
      <div ref={inner} className="absolute left-0 top-0 origin-top-left" style={{ width, transform: `scale(${box?.s ?? 0.6})` }}>
        {children}
      </div>
    </div>
  );
}
