"use client";

import { useState } from "react";
import { Check, RotateCcw } from "lucide-react";
import clsx from "clsx";

// Vardiya havuzu denemesi: bırak, al, (moda göre) onayla. Örnek veri.
export default function PoolFlow() {
  const [needsOk, setNeedsOk] = useState(true);
  const [step, setStep] = useState(0);
  const last = needsOk ? 3 : 2;
  const owner = step >= last ? "Selin Arslan" : "Mert Aydın";
  const stages = ["Vardiya Mert'te", "Havuzda, alıcı bekliyor", ...(needsOk ? ["Selin aldı, onay bekliyor"] : []), "Vardiya Selin'de"];
  const action = step === 0 ? "Mert: havuza bırak" : step === 1 ? "Selin: vardiyayı al" : step < last ? "Yönetici: onayla" : "Baştan dene";

  return (
    <div className="rounded-2xl border border-line bg-milk p-5 sm:p-7">
      <div role="group" aria-label="Onay modu" className="inline-flex rounded-full bg-foam p-1">
        {[
          { v: true, l: "Onay gerekli" },
          { v: false, l: "Açık" },
        ].map((m) => (
          <button
            key={m.l}
            type="button"
            aria-pressed={needsOk === m.v}
            onClick={() => {
              setNeedsOk(m.v);
              setStep(0);
            }}
            className={clsx("h-11 rounded-full px-4 text-sm font-semibold", needsOk === m.v ? "bg-espresso text-milk" : "text-muted")}
          >
            {m.l}
          </button>
        ))}
      </div>
      <ol className="mt-6 grid gap-2 md:grid-cols-4">
        {stages.map((s, i) => (
          <li
            key={s}
            aria-current={i === step ? "step" : undefined}
            className={clsx("rounded-xl border p-3 text-sm font-medium transition-colors", i === step ? "border-espresso bg-foam text-espresso" : "border-line text-muted")}
          >
            <span className="mb-2 flex size-6 items-center justify-center rounded-full border border-line-strong text-xs tabular-nums">
              {i < step ? <Check size={13} aria-label="tamam" /> : i + 1}
            </span>
            {s}
          </li>
        ))}
      </ol>
      <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p role="status" className="text-base text-espresso">
          Örnek vardiya: Cumartesi 16:00–23:00, Kasiyer, <strong className="font-semibold">{owner}</strong>
        </p>
        <button
          type="button"
          onClick={() => setStep(step >= last ? 0 : step + 1)}
          className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-espresso px-6 font-semibold text-milk hover:bg-espresso-2"
        >
          {step >= last && <RotateCcw size={16} aria-hidden="true" />}
          {action}
        </button>
      </div>
    </div>
  );
}
