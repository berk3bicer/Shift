"use client";

import { useState } from "react";
import clsx from "clsx";
import { Pause, Play } from "lucide-react";
import { OPERATIONS_ONLY } from "@/lib/pilot";

// Akan dev yazı şeridi. Sürekli hareket olduğu için durdurma düğmesi var (WCAG 2.2.2).
const ROWS = [
  ["Vardiya çizelgesi", "Açılış listesi", "Giriş-çıkış", "Fazla mesai", "Eğitim kartları"],
  ["Vardiya havuzu", "Hijyen defteri", "Görev panosu", OPERATIONS_ONLY ? "Nabız ve takdir" : "Belge takibi", "Vardiya defteri"],
];

export default function Marquee() {
  const [paused, setPaused] = useState(false);
  return (
    <section aria-label="Shiftle'de neler var" className="relative overflow-clip py-10 sm:py-16">
      <p className="sr-only">{ROWS.flat().join(", ")}</p>
      {ROWS.map((row, r) => (
        <div key={r} aria-hidden="true" className={clsx("marquee", r === 1 && "marquee-back", paused && "marquee-paused")}>
          {[0, 1].map((copy) => (
            <span key={copy} className="flex shrink-0 items-center">
              {row.map((w) => (
                <span key={w} className="flex items-center gap-8 pr-8 font-display text-[clamp(2.75rem,8vw,7rem)] font-bold leading-[1.15] tracking-[-0.03em]">
                  <span className={r === 1 ? "marquee-outline" : "text-espresso"}>{w}</span>
                  <span className="size-4 rounded-[4px] bg-crema sm:size-6" />
                </span>
              ))}
            </span>
          ))}
        </div>
      ))}
      <div className="mx-auto mt-4 flex max-w-[1200px] justify-end px-5 sm:px-8">
        <button
          type="button"
          onClick={() => setPaused((p) => !p)}
          aria-pressed={paused}
          className="inline-flex h-11 items-center gap-2 text-sm font-semibold text-muted hover:text-espresso motion-reduce:hidden"
        >
          {paused ? <Play size={14} aria-hidden="true" /> : <Pause size={14} aria-hidden="true" />}
          {paused ? "Şeridi oynat" : "Şeridi durdur"}
        </button>
      </div>
    </section>
  );
}
