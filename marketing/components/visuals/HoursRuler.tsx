"use client";

import { useState } from "react";
import clsx from "clsx";

// 45 saat cetveli: çalışılan günleri ve günlük süreyi seç, haftalık toplamı gör.
const DAYS = ["Pzt", "Sal", "Çar", "Per", "Cum", "Cmt", "Paz"];
const MAX = 84;

export default function HoursRuler() {
  const [on, setOn] = useState([true, true, true, true, true, false, false]);
  const [len, setLen] = useState(9);
  const total = on.filter(Boolean).length * len;
  const extra = Math.max(0, total - 45);

  return (
    <div className="rounded-2xl border border-line bg-milk p-5 sm:p-7">
      <p className="font-display text-h3 text-espresso">45 saat cetveli</p>
      <div role="group" aria-label="Çalışılan günler" className="mt-4 grid grid-cols-7 gap-1 sm:gap-1.5">
        {DAYS.map((d, i) => (
          <button
            key={d}
            type="button"
            aria-pressed={on[i]}
            onClick={() => setOn(on.map((v, k) => (k === i ? !v : v)))}
            className={clsx("h-11 rounded-lg text-[0.8125rem] font-medium sm:text-sm transition-colors", on[i] ? "bg-espresso text-milk" : "border border-line-strong text-muted hover:bg-foam")}
          >
            {d}
          </button>
        ))}
      </div>
      <label className="mt-4 block text-sm font-medium text-espresso">
        Günlük çalışma: <span className="tabular-nums">{len} saat</span>
        <input type="range" min={4} max={12} value={len} onChange={(e) => setLen(Number(e.target.value))} className="mt-1 h-11 w-full accent-espresso" />
      </label>
      <div className="relative mt-2 h-4 overflow-hidden rounded-full bg-foam" aria-hidden="true">
        <span className="absolute inset-0 origin-left bg-crema transition-transform duration-300 motion-reduce:transition-none" style={{ transform: `scaleX(${total / MAX})` }} />
        <span className="absolute inset-0 origin-left bg-espresso transition-transform duration-300 motion-reduce:transition-none" style={{ transform: `scaleX(${Math.min(total, 45) / MAX})` }} />
        <span className="absolute inset-y-0 w-0.5 bg-milk" style={{ left: `${(45 / MAX) * 100}%` }} />
      </div>
      <p role="status" className="mt-3 text-base text-espresso">
        <strong className="font-semibold tabular-nums">{total} saat.</strong>{" "}
        {extra ? `${extra} saati fazla mesai, saat ücreti %50 zamlı.` : "45 saatlik sınırın içinde."}
        {len > 11 && " Günlük çalışma 11 saati aşamaz."}
      </p>
    </div>
  );
}
