"use client";

import { useEffect } from "react";
import { SW_URL } from "@/lib/pwa"; // import, kurulum olayını da dinlemeye başlar

// Service worker'ı kaydeder. Görsel çıktısı yok, kök layout'ta global.
// Production'da çevrimdışı kopya + push; geliştirmede yalnız push (SW_URL "?dev=1" taşır, sw.js hiçbir şey
// saklamaz). Eskiden geliştirmede SW, Turbopack'in içerik-hash'siz CSS/JS parçalarını saklayıp normal
// F5'te bayat tema / siyah ekran yaratıyordu; o sürümden kalan kopyalar da burada silinir.
export default function PwaRegistrar() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    // Kayıt başarısız olsa da uygulama normal çalışır.
    const register = () => navigator.serviceWorker.register(SW_URL, { scope: "/" }).catch(() => {});

    if (process.env.NODE_ENV !== "production") {
      if ("caches" in window) {
        caches.keys().then((keys) => keys.forEach((k) => caches.delete(k))).catch(() => {});
      }
      register();
      return;
    }
    if (document.readyState === "complete") {
      register();
      return;
    }
    window.addEventListener("load", register);
    return () => window.removeEventListener("load", register);
  }, []);
  return null;
}
