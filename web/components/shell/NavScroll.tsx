"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";

// Yalnız menü kayar (scrollIntoView sayfayı da kaydırabilir). 44px pay, satır solan kenarın altında kalmasın.
function reveal(el: HTMLElement) {
  const active = el.querySelector<HTMLElement>('[aria-current="page"]');
  if (!active || el.clientHeight === 0) return;
  const box = el.getBoundingClientRect();
  const row = active.getBoundingClientRect();
  if (row.top < box.top + 44) el.scrollTop -= box.top + 44 - row.top;
  else if (row.bottom > box.bottom - 44) el.scrollTop += row.bottom - (box.bottom - 44);
}

/** Menünün kaydırılan alanı: açık sayfanın satırı görünür kalır, devamı olan kenar solar. */
export function NavScroll({ className, children }: { className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const pathname = usePathname();

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const mark = () => {
      el.toggleAttribute("data-more-top", el.scrollTop > 4);
      el.toggleAttribute("data-more-bottom", el.scrollTop + el.clientHeight < el.scrollHeight - 4);
    };
    // Mobil çekmece kapalıyken ölçü sıfırdır, açılınca açık sayfanın satırı da görünür yapılır.
    let hidden = el.clientHeight === 0;
    el.addEventListener("scroll", mark, { passive: true });
    const ro = new ResizeObserver(() => {
      if (hidden && el.clientHeight > 0) reveal(el);
      hidden = el.clientHeight === 0;
      mark();
    });
    ro.observe(el);
    return () => {
      el.removeEventListener("scroll", mark);
      ro.disconnect();
    };
  }, []);

  useEffect(() => {
    if (ref.current) reveal(ref.current);
  }, [pathname]);

  return (
    <div ref={ref} className={cn("ui-scroll-fade min-h-0 flex-1 overflow-y-auto", className)}>
      {children}
    </div>
  );
}
