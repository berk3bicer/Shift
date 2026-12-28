"use client";

import { useEffect, useState } from "react";
import { wallMs } from "./break-timer";
import { nowWallClock } from "./date";

// Telefonun saati yanlışsa sayaç kaymasın: sunucunun saatiyle farkı her yanıt için bir kez hesaplanır
// (geri tuşuyla dönülen eski sayfa aynı farkı kullanır).
const offsets = new Map<string, number>();

/** Sunucuya göre şu an (duvar saati, ms), saniyede bir. İlk çizimde null (hydration). */
export function useServerNow(serverNow: string): number | null {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    let offset = offsets.get(serverNow);
    if (offset === undefined) {
      // Bağlantı yokken sayfa kayıttan gelir, içindeki saat eskidir: cihazın saatine güvenilir.
      offset = navigator.onLine ? wallMs(serverNow) - Date.now() : wallMs(nowWallClock()) - Math.floor(Date.now() / 60_000) * 60_000;
      offsets.set(serverNow, offset);
    }
    const by = offset;
    const tick = () => setNow(Math.floor((Date.now() + by) / 1000) * 1000);
    tick();
    const timer = setInterval(tick, 250);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [serverNow]);
  return now;
}
