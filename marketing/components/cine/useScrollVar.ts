"use client";

import { useEffect, type RefObject } from "react";

/** Kaydırma ilerlemesini (0–1) CSS değişkeni --p olarak yazar. JS yoksa CSS varsayılanı (bitmiş hâl) geçerli. */
export function useScrollVar(ref: RefObject<HTMLElement | null>, progress: (rect: DOMRect, vh: number) => number) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let frame = 0;
    const write = () => {
      frame = 0;
      const p = Math.min(1, Math.max(0, progress(el.getBoundingClientRect(), window.innerHeight)));
      el.style.setProperty("--p", p.toFixed(3));
    };
    const queue = () => {
      if (!frame) frame = requestAnimationFrame(write);
    };
    write();
    window.addEventListener("scroll", queue, { passive: true });
    window.addEventListener("resize", queue);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", queue);
      window.removeEventListener("resize", queue);
    };
  }, [ref, progress]);
}
