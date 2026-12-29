"use client";

import { useState } from "react";
import { LogIn, LogOut, RotateCcw } from "lucide-react";
import clsx from "clsx";
import BigClock from "@/components/product/BigClock";
import { OPERATIONS_ONLY } from "@/lib/pilot";

// Giriş-çıkıştan bordroya: üç adımlı deneme. Soldaki kart personelin Giriş / Çıkış ekranı (web StaffClock).
// Saatler ve ücret örnektir (saat ücreti ₺200).
const STEPS = [
  { label: "Giriş yap", icon: LogIn, look: "bg-ok text-milk hover:bg-[#285c37]", now: "08:02", hint: "Vardiyana başlarken giriş yap." },
  { label: "Çıkış yap", icon: LogOut, look: "bg-crema text-espresso hover:bg-[#ffb02e]", now: "17:02", hint: "Vardiyan bitti, çıkış yapmayı unutma." },
  { label: "Baştan dene", icon: RotateCcw, look: "bg-milk text-espresso hover:bg-foam", now: "17:02", hint: OPERATIONS_ONLY ? "Kaydın puantaja işlendi." : "Kaydın bordroya işlendi." },
];

export default function ClockFlow() {
  const [step, setStep] = useState(0);
  const { label, icon: Icon, look, now, hint } = STEPS[step];
  const inside = step === 1;

  const rows = [
    { l: "Giriş", v: step > 0 ? "08:02" : "bekleniyor", done: step > 0 },
    { l: "Çıkış", v: step > 1 ? "17:02" : step > 0 ? "devam ediyor" : "bekleniyor", done: step > 1 },
    { l: "Bugünkü süre", v: step > 1 ? "9 saat" : "hesaplanmadı", done: step > 1 },
    { l: "Haftalık toplam", v: step > 1 ? "48 saat" : "39 saat", done: true },
    OPERATIONS_ONLY
      ? { l: "Fazla mesai (45 saat üstü)", v: step > 1 ? "3 saat" : "yok", done: step > 1 }
      : { l: "Fazla mesai (45 üstü, %50 zamlı)", v: step > 1 ? "3 saat × ₺300 = ₺900" : "yok", done: step > 1 },
  ];

  return (
    <div className="grid gap-4 md:grid-cols-[minmax(0,320px)_minmax(0,1fr)]">
      <div className="flex flex-col justify-between gap-4 rounded-2xl bg-espresso p-5 text-milk">
        <p className="flex items-center justify-between gap-3 text-sm">
          <span key={String(inside)} className="anim-swap flex items-center gap-2 font-medium">
            <span aria-hidden="true" className={clsx("size-2 rounded-full", inside ? "bg-crema" : "border-[1.5px] border-foam-ink")} />
            {inside ? "İçeridesin" : "Dışarıdasın"}
          </span>
          <span className="text-foam-ink">11 Aralık Cuma</span>
        </p>
        <div className="flex flex-col items-center text-center">
          <span className="sr-only">{`Saat ${now}`}</span>
          <span key={now} aria-hidden="true" className="anim-swap"><BigClock time={now} className="text-[clamp(4rem,19vw,5rem)]" /></span>
          <p className="text-sm text-foam-ink">{hint}</p>
        </div>
        <button
          type="button"
          onClick={() => setStep((s) => (s + 1) % STEPS.length)}
          className={clsx("inline-flex h-14 items-center justify-center gap-2 rounded-xl text-base font-semibold transition-colors", look)}
        >
          <Icon size={18} aria-hidden="true" />
          {label}
        </button>
      </div>
      <div className="flex flex-col rounded-2xl border border-line bg-milk px-5">
        <p className="border-b border-line py-4 text-sm text-muted"><strong className="font-semibold text-espresso">Elif Şahin</strong>, vardiyası 08:00–16:00. Örnek veri.{OPERATIONS_ONLY ? "" : " Saat ücreti ₺200."}</p>
        <dl role="status" className="divide-y divide-line">
          {rows.map((r) => (
            <div key={r.l} className="flex flex-wrap items-baseline justify-between gap-2 py-3.5">
              <dt className="text-sm text-muted">{r.l}</dt>
              <dd key={r.v} className={clsx("anim-swap text-base font-semibold tabular-nums", r.done ? "text-espresso" : "text-muted")}>{r.v}</dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}
