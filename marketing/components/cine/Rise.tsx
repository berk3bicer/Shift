"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

/** [data-rise] öğeleri görünür alana girerken yükselir. Yalnız ekranın altındakiler gizlenir; JS yoksa her şey görünür. */
export default function Rise() {
  const path = usePathname();

  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const io = new IntersectionObserver(
      (entries) =>
        entries.forEach((e) => {
          if (!e.isIntersecting) return;
          e.target.removeAttribute("data-wait");
          io.unobserve(e.target);
        }),
      { rootMargin: "0px 0px -8% 0px" },
    );
    document.querySelectorAll<HTMLElement>("[data-rise]").forEach((el) => {
      if (el.getBoundingClientRect().top < window.innerHeight) return;
      el.setAttribute("data-wait", "");
      io.observe(el);
    });
    return () => {
      io.disconnect();
      document.querySelectorAll("[data-wait]").forEach((el) => el.removeAttribute("data-wait"));
    };
  }, [path]);

  return null;
}
