"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Sayfa görünürken aralıkla tazeler. Açık pencere varken ya da bağlantı yokken bekler:
 *  yazılan yarım kalmasın, hata ekranı açılmasın. */
export function useRefreshEvery(ms: number, on = true) {
  const router = useRouter();
  useEffect(() => {
    if (!on) return;
    const timer = setInterval(() => {
      if (document.visibilityState === "hidden" || !navigator.onLine || document.querySelector("dialog[open]")) return;
      router.refresh();
    }, ms);
    return () => clearInterval(timer);
  }, [router, ms, on]);
}
