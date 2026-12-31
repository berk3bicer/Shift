"use client";

import { useEffect } from "react";

/** Listeler HTML'de açık gelir (JS'siz de okunur); dar ekranda ilki dışındakiler kapanır. */
export default function FoldOnPhone({ target }: { target: string }) {
  useEffect(() => {
    if (!matchMedia("(max-width: 47.99rem)").matches) return;
    document.querySelectorAll<HTMLDetailsElement>(`#${target} details`).forEach((el, i) => {
      if (i > 0) el.open = false;
    });
  }, [target]);
  return null;
}
