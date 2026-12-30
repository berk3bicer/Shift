"use client";

import { useRef, useState } from "react";
import { flushSync } from "react-dom";

/** "… daha" düğmesi: gizli satırları açar, klavye odağı ilk yeni satıra geçer (düğme kaybolunca odak boşa düşmesin). */
export function useShowMore() {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  function reveal() {
    const first = Array.from(box.current?.querySelectorAll<HTMLElement>("li") ?? []).find((li) => li.getClientRects().length === 0);
    flushSync(() => setOpen(true));
    if (!first) return;
    first.tabIndex = -1;
    first.focus({ preventScroll: true });
  }
  return { open, box, reveal };
}
