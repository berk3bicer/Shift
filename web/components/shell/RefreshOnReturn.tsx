"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { todayIso } from "@/lib/date";
import { keepOffline } from "@/lib/pwa";

// Kurulu uygulama arka plandan kaldığı yerden açılır: sabah açan kişi dünkü ekranı görürdü.
// Uygulamaya dönünce (2 dakikadan uzun aradan sonra) ya da gün değişince veriler tazelenir.
// Yeni bildirim düşünce de tazelenir (zil haber verir): atanan görev açık duran listede hemen görünsün.
// router.refresh() yazılanı ve kaydırma yerini korur; yine de açık pencere varken beklenir.
const AWAY_MS = 2 * 60_000;
export const NEWS_EVENT = "shiftle:yeni-bildirim";

export default function RefreshOnReturn({ keep }: { keep?: string }) {
  const router = useRouter();

  useEffect(() => {
    let day = todayIso();
    let hiddenAt = Date.now();
    let stale = false;
    const paths = keep ? keep.split(" ") : [];

    const check = () => {
      if (document.visibilityState === "hidden") return;
      if (!stale && todayIso() === day) return;
      if (!navigator.onLine || document.querySelector("dialog[open]")) return; // sonraki yoklamada
      stale = false;
      day = todayIso();
      router.refresh();
      keepOffline(paths);
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
        hiddenAt = Date.now();
        return;
      }
      if (Date.now() - hiddenAt > AWAY_MS) stale = true;
      check();
    };

    const onNews = () => {
      stale = true;
      check();
    };

    const first = setTimeout(() => {
      keepOffline(paths);
      if (paths.includes("/today/clock")) void import("qr/decode.js").catch(() => {}); // QR okuyucu da telefonda dursun
    }, 4000); // açılışı yavaşlatmasın
    const timer = setInterval(check, 60_000); // tezgahta açık duran tablet gece yarısını geçince
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener(NEWS_EVENT, onNews);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener(NEWS_EVENT, onNews);
    };
  }, [router, keep]);

  return null;
}
