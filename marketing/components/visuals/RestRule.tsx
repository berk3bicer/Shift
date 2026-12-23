"use client";

import { useState } from "react";
import { CircleAlert, CircleCheck } from "lucide-react";
import clsx from "clsx";

// Kapanıştan açılışa dinlenme: ShiftRuleChecker'daki 11 saat kuralının denemesi.
const CLOSE = [20, 21, 22, 23, 24];
const OPEN = [7, 8, 9, 10, 11, 12];
const t = (h: number) => `${String(h % 24).padStart(2, "0")}:00`;

export default function RestRule() {
  const [close, setClose] = useState(23);
  const [open, setOpen] = useState(7);
  const rest = 24 - close + open;
  const ok = rest >= 11;

  const pick = (label: string, list: number[], value: number, set: (n: number) => void) => (
    <fieldset className="min-w-0">
      <legend className="text-sm font-semibold text-espresso">{label}</legend>
      <div className={clsx("mt-2 grid gap-1.5 sm:flex sm:flex-wrap", list.length === 5 ? "grid-cols-5" : "grid-cols-3")}>
        {list.map((h) => (
          <button
            key={h}
            type="button"
            aria-pressed={value === h}
            onClick={() => set(h)}
            className={clsx("h-11 rounded-lg px-0 text-sm sm:px-3 font-medium tabular-nums transition-colors", value === h ? "bg-espresso text-milk" : "border border-line-strong bg-milk text-espresso hover:bg-foam")}
          >
            {t(h)}
          </button>
        ))}
      </div>
    </fieldset>
  );

  // 36 saatlik şerit: 16:00'dan ertesi gün 16:00'ya
  const pos = (h: number) => ((h - 16) / 24) * 100;

  return (
    <div className="rounded-2xl border border-line bg-milk p-5 sm:p-7">
      <h3 className="font-display text-h3 text-espresso">Kapanıştan açılışa kaç saat?</h3>
      <div className="mt-5 grid gap-5 md:grid-cols-2">
        {pick("Akşam vardiyası bitiyor", CLOSE, close, setClose)}
        {pick("Ertesi sabah başlıyor", OPEN, open, setOpen)}
      </div>
      <div className="relative mt-7 h-10 overflow-hidden rounded-lg bg-foam" aria-hidden="true">
        <span className="absolute inset-y-0 left-0 bg-espresso" style={{ width: `${pos(close)}%` }} />
        <span className="absolute inset-y-0 right-0 bg-espresso" style={{ left: `${pos(24 + open)}%` }} />
        <span className="absolute inset-y-0 border-r-2 border-dashed border-crema" style={{ left: `${pos(close + 11)}%` }} />
      </div>
      <p role="status" className={clsx("mt-4 flex items-start gap-2 text-base font-medium", ok ? "text-ok" : "text-warn-ink")}>
        {ok ? <CircleCheck className="mt-1 size-4 shrink-0" aria-hidden="true" /> : <CircleAlert className="mt-1 size-4 shrink-0" aria-hidden="true" />}
        {ok ? `${rest} saat dinlenme. Uyarı yok.` : `${rest} saat dinlenme. En az 11 saat önerilir; çizelge uyarır.`}
      </p>
    </div>
  );
}
