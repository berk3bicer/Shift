"use client";

import { useEffect, useState } from "react";
import { nowWallClock } from "./date";

/** Şu anki duvar saati ("yyyy-MM-ddTHH:mm"), dakika dönünce yenilenir. İlk çizimde null: sunucunun
 *  çizdiği saat bayat olabilir. Cihazın saatidir; kayda yazılan saat sunucudan gelir. */
export function useWallClock(): string | null {
  const [now, setNow] = useState<string | null>(null);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      clearTimeout(timer);
      setNow(nowWallClock());
      timer = setTimeout(tick, 60_000 - (Date.now() % 60_000) + 20);
    };
    tick();
    document.addEventListener("visibilitychange", tick); // telefon uyanınca bekletme
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, []);
  return now;
}
