"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

/**
 * [data-rise] öğeleri görünür alana girerken yükselir. [data-play] yerinde durur, içindeki `.act` parçaları
 * sahnenin dörtte biri göründüğünde oynar; sahnede [data-cue] varsa o parçanın görünmesi beklenir. Yalnız ekranın altındakiler gizlenir; JS yoksa her şey görünür.
 */
export default function Rise() {
  const path = usePathname();

  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const reveal: IntersectionObserverCallback = (entries, io) =>
      entries.forEach((e) => {
        if (!e.isIntersecting) return;
        (e.target.closest("[data-wait]") ?? e.target).removeAttribute("data-wait");
        io.unobserve(e.target);
      });
    const rise = new IntersectionObserver(reveal, { rootMargin: "0px 0px -8% 0px" });
    const play = new IntersectionObserver(reveal, { rootMargin: "0px 0px -15% 0px", threshold: 0.25 });
    document.querySelectorAll<HTMLElement>("[data-rise], [data-play]").forEach((el) => {
      if (el.getBoundingClientRect().top < window.innerHeight) return;
      el.setAttribute("data-wait", "");
      (el.hasAttribute("data-play") ? play : rise).observe(el.querySelector("[data-cue]") ?? el);
    });
    return () => {
      rise.disconnect();
      play.disconnect();
      document.querySelectorAll("[data-wait]").forEach((el) => el.removeAttribute("data-wait"));
    };
  }, [path]);

  return null;
}
