"use client";

import { useState } from "react";
import { Check, RotateCcw } from "lucide-react";

type Item = { text: string; time: string; value?: string };

const d = (ms: number) => ({ animationDelay: `${ms}ms` });

/** Açılıştaki canlı liste: alanın kendi listesi madde madde işaretlenir, saati ve ölçüsü yazılır. */
export default function SectorScene({ title, who, items, more }: { title: string; who: string; items: Item[]; more: number }) {
  const [run, setRun] = useState(0);
  return (
    <div className="rounded-[2rem] bg-milk p-5 text-espresso shadow-frame sm:p-7">
      <div key={run}>
        <p className="flex flex-wrap items-baseline justify-between gap-x-4">
          <span className="font-display text-h3">{title}</span>
          <span className="text-sm text-muted">{who}</span>
        </p>
        <ul className="mt-3">
          {items.map((item, i) => (
            <li key={item.text} className="flex items-start gap-3 border-t border-line py-3 text-[0.9375rem] font-medium leading-snug">
              <span className="relative size-6 shrink-0 rounded-lg border-2 border-espresso">
                <span className="pop absolute -inset-0.5 flex items-center justify-center rounded-lg bg-espresso text-crema" style={d(700 + i * 420)}>
                  <Check size={15} strokeWidth={3} aria-hidden="true" />
                </span>
              </span>
              <span className="min-w-0 flex-1 pt-0.5">{item.text}</span>
              <span className="pop shrink-0 pt-0.5 text-right tabular-nums" style={d(780 + i * 420)}>
                {item.value && <span className="block font-display text-lg font-bold leading-none">{item.value}</span>}
                <span className="text-sm font-normal text-muted">{item.time}</span>
              </span>
            </li>
          ))}
        </ul>
        {more > 0 && <p className="border-t border-line pt-3 text-sm text-muted">Listede {more} madde daha var.</p>}
      </div>
      <p className="mt-3 flex items-center justify-between gap-3 border-t border-line pt-3 text-sm text-muted">
        <span>Örnek veriyle canlandırma</span>
        <button type="button" onClick={() => setRun((n) => n + 1)} className="inline-flex min-h-11 shrink-0 items-center gap-1.5 font-semibold text-espresso">
          <RotateCcw size={14} aria-hidden="true" /> Tekrar oynat
        </button>
      </p>
    </div>
  );
}
