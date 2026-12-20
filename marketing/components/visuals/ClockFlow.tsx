"use client";

import { useState } from "react";
import { LogIn, LogOut, RotateCcw } from "lucide-react";
import clsx from "clsx";

// Giriş-çıkıştan bordroya: üç adımlı deneme. Saatler ve ücret örnektir (saat ücreti ₺200).
const STEPS = ["Giriş yap", "Çıkış yap"];

export default function ClockFlow() {
  const [step, setStep] = useState(0);
  const inAt = step > 0 ? "08:02" : "";
  const outAt = step > 1 ? "17:02" : "";

  const rows = [
    { l: "Giriş", v: inAt || "bekleniyor", done: step > 0 },
    { l: "Çıkış", v: outAt || (step > 0 ? "devam ediyor" : "bekleniyor"), done: step > 1 },
    { l: "Bugünkü süre", v: step > 1 ? "9 saat" : "hesaplanmadı", done: step > 1 },
    { l: "Haftalık toplam", v: step > 1 ? "48 saat" : "39 saat", done: true },
    { l: "Fazla mesai (45 üstü, %50 zamlı)", v: step > 1 ? "3 saat × ₺300 = ₺900" : "yok", done: step > 1 },
  ];

  return (
    <div className="grid gap-4 md:grid-cols-[minmax(0,280px)_minmax(0,1fr)]">
      <div className="flex flex-col justify-between gap-6 rounded-2xl bg-espresso p-6 text-milk">
        <div>
          <p className="text-sm text-foam-ink">Personelin telefonu (örnek veri, saat ücreti ₺200)</p>
          <p className="mt-2 font-display text-h3">Elif Şahin</p>
          <p className="text-sm text-foam-ink">Cuma vardiyası 08:00–17:00</p>
        </div>
        <button
          type="button"
          onClick={() => setStep((s) => (s > 1 ? 0 : s + 1))}
          className="inline-flex h-14 items-center justify-center gap-2 rounded-xl bg-milk text-base font-semibold text-espresso hover:bg-foam"
        >
          {step === 0 ? <LogIn size={18} aria-hidden="true" /> : step === 1 ? <LogOut size={18} aria-hidden="true" /> : <RotateCcw size={18} aria-hidden="true" />}
          {STEPS[step] ?? "Baştan dene"}
        </button>
      </div>
      <dl role="status" className="divide-y divide-line rounded-2xl border border-line bg-milk px-5">
        {rows.map((r) => (
          <div key={r.l} className="flex flex-wrap items-baseline justify-between gap-2 py-4">
            <dt className="text-sm text-muted">{r.l}</dt>
            <dd key={r.v} className={clsx("anim-swap text-base font-semibold tabular-nums", r.done ? "text-espresso" : "text-muted")}>{r.v}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
