"use client";

import { useEffect, useRef } from "react";

// İşlem sonucu sayfanın üstündeki bantta yazar. Uzun listede aşağıdaki bir düğmeye basan kişi
// bandı görmez, "olmadı" sanıp yeniden basar: sonuç gelince bant ekranda değilse ona kaydırır.
export function useReveal(result: unknown) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!result) return;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    ref.current?.scrollIntoView({ block: "nearest", behavior: calm ? "auto" : "smooth" });
  }, [result]);
  return ref;
}
