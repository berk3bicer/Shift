"use client";

import { useEffect, useState } from "react";
import { clockQrUrl, type ClockQrCode } from "./clock-qr";
import { qrImage } from "./qr-image";

// now: sunucunun saati (varsa). Kod tam saniyesinde değişsin diye.
type Rotating = ClockQrCode & { secondsLeft: number; now?: string };

// Sunucu süresi yeni dolan kodu 20 sn daha kabul eder: yenisi gelene kadar eskisi durabilir.
const GRACE_MS = 5000;

// Sabit durmalı: her çizimde yeni bir işlev olursa etki baştan kurulur ve kod durmadan yeniden istenir.
const always = () => true;

// Dönen kodu yeniler ve görsele çevirir. Panelin QR penceresi ve şube ekranı kullanır.
// Yenilenemeyen kod birkaç saniye sonra kalkar (`image` boşalır): okutulamayacak kod ekranda durmaz.
// `load` ve `retry` sabit kalmalı (useCallback ya da bileşen dışında). retry(err) false dönerse yeniden denenmez.
export function useClockQr<T extends Rotating>(load: () => Promise<T>, retry: (err: unknown) => boolean = always) {
  const [code, setCode] = useState<T | null>(null);
  const [image, setImage] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);

  useEffect(() => {
    let cancelled = false;
    let next: ReturnType<typeof setTimeout> | undefined;
    let expiry: ReturnType<typeof setTimeout> | undefined;

    async function refresh() {
      clearTimeout(next);
      try {
        const fresh = await load();
        if (cancelled) return;
        const left = fresh.secondsLeft * 1000 - (fresh.now ? Date.parse(fresh.now) % 1000 : 0);
        setCode(fresh);
        setImage(qrImage(clockQrUrl(window.location.origin, fresh)));
        setError(null);
        clearTimeout(next); // aynı anda iki yenileme sürdüyse tek zamanlayıcı kalsın
        clearTimeout(expiry);
        next = setTimeout(refresh, left + 50);
        expiry = setTimeout(() => setImage(null), left + GRACE_MS);
      } catch (err) {
        if (cancelled) return;
        setError(err);
        clearTimeout(next);
        if (retry(err)) next = setTimeout(refresh, 4000);
        else setImage(null);
      }
    }
    refresh();

    // Arka planda zamanlayıcılar yavaşlar: geri dönünce beklemeden tazele.
    const onVisible = () => { if (document.visibilityState === "visible") refresh(); };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", refresh);
    return () => {
      cancelled = true;
      clearTimeout(next);
      clearTimeout(expiry);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", refresh);
    };
  }, [load, retry]);

  return { code, image, error };
}
