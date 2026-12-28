"use client";

import { useState } from "react";
import { Check, Clock, Hand, RotateCcw, Thermometer, X } from "lucide-react";
import clsx from "clsx";
import { toneStyle, type Position } from "@/components/product/parts";
import BranchScreen from "@/components/product/BranchScreen";
import { Face } from "@/components/product/PulseScreen";

// Her modülün küçük canlı sahnesi: bir kez oynar, "Tekrar oynat" ile yeniden. Örnek veri.
const d = (ms: number) => ({ animationDelay: `${ms}ms` });

function Shifts() {
  // [gün, satır, pozisyon, başlangıç, bitiş]
  const blocks: [number, number, Position, string, string][] = [
    [0, 0, "Satış", "07:00", "15:00"], [2, 0, "Satış", "07:00", "15:00"], [4, 0, "Satış", "08:00", "16:00"],
    [0, 1, "Karşılama", "10:00", "18:00"], [1, 1, "Karşılama", "10:00", "18:00"], [3, 1, "Karşılama", "10:00", "18:00"], [4, 1, "Karşılama", "12:00", "20:00"],
    [1, 2, "Kasiyer", "12:00", "20:00"], [2, 2, "Kasiyer", "16:00", "23:00"], [3, 2, "Kasiyer", "12:00", "20:00"],
    [0, 3, "Depo", "16:00", "23:00"], [2, 3, "Depo", "07:30", "15:30"], [4, 3, "Depo", "07:00", "15:00"],
  ];
  return (
    <>
      <div className="grid grid-cols-5 gap-1.5 text-center text-sm font-semibold text-espresso">
        {["Pzt", "Sal", "Çar", "Per", "Cum"].map((g) => <span key={g}>{g}</span>)}
      </div>
      <div className="mt-2 grid grid-cols-5 grid-rows-4 gap-1.5">
        {blocks.map(([c, r, pos, from, to], i) => (
          <span
            key={i}
            className={clsx("drop flex h-14 flex-col justify-center rounded-xl bg-tone px-2 text-[0.8125rem] font-semibold leading-tight tabular-nums sm:px-3", pos === "Depo" ? "text-espresso" : "text-milk")}
            style={{ gridColumn: c + 1, gridRow: r + 1, ...toneStyle(pos), ...d(200 + (c * 2 + r) * 110) }}
          >
            {from}
            <span className="font-normal">{to}</span>
          </span>
        ))}
      </div>
      <p className="pop mt-5 inline-flex items-center gap-2 rounded-full bg-night px-4 py-2 text-sm font-semibold text-milk" style={d(1900)}>
        <Check size={16} aria-hidden="true" className="text-crema" /> Hafta yayınlandı
      </p>
    </>
  );
}

function Tasks() {
  const list = ["Cihazları aç", "Kasayı say", "Depoyu kontrol et", "Vitrini hazırla", "Kapıyı aç"];
  return (
    <>
      <p className="font-display text-h3 text-espresso">Açılış listesi</p>
      <ul className="mt-3 space-y-2">
        {list.map((t, i) => (
          <li key={t} className="drop flex items-center gap-3 rounded-2xl bg-foam px-4 py-3 text-[0.9375rem] font-semibold text-espresso" style={d(100 + i * 90)}>
            <span className="relative flex size-6 shrink-0 items-center justify-center rounded-lg border-2 border-espresso">
              <span className="pop absolute -inset-0.5 flex items-center justify-center rounded-lg bg-espresso text-crema" style={d(900 + i * 420)}>
                <Check size={15} strokeWidth={3} aria-hidden="true" />
              </span>
            </span>
            {t}
          </li>
        ))}
      </ul>
    </>
  );
}

// Dakika döner, ekran yeni kodu gösterir, okutan kişi listeye düşer.
function Punch() {
  const log = [["06:58", "Deniz giriş yaptı"], ["08:00", "Elif giriş yaptı"]];
  return (
    <div data-play>
      <BranchScreen delay={900} />
      <ul className="mt-4 space-y-2">
        {log.map(([t, x], i) => (
          <li key={t} className="drop flex items-center justify-between rounded-2xl bg-foam px-4 py-3 text-[0.9375rem] text-espresso" style={d(i ? 2300 : 0)}>
            <span className="font-semibold">{x}</span>
            <span className="tabular-nums">{t}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Swap() {
  return (
    <>
      <div className="flex items-center justify-between">
        {[["M", "Mert", "gelemiyor"], ["S", "Selin", "alıyor"]].map(([h, n, s], i) => (
          <p key={n} className="flex w-24 flex-col items-center text-center text-sm text-espresso">
            <span className={clsx("flex size-20 items-center justify-center rounded-full font-display text-3xl font-bold", i ? "bg-crema text-espresso" : "bg-espresso text-milk")}>{h}</span>
            <strong className="mt-2 text-base">{n}</strong>
            {s}
          </p>
        ))}
      </div>
      <div className="relative mt-6 h-24">
        <p className="travel absolute left-0 top-0 w-40 rounded-2xl bg-pos-kasiyer p-3 text-milk">
          <span className="block text-sm font-semibold">Cumartesi</span>
          <span className="block font-display text-lg font-bold tabular-nums">16:00–23:00</span>
        </p>
      </div>
      <p className="pop mt-2 inline-flex items-center gap-2 rounded-full bg-foam px-4 py-2 text-sm font-semibold text-espresso" style={d(2500)}>
        <Check size={16} aria-hidden="true" /> Sen onayladın, çizelge güncellendi
      </p>
    </>
  );
}

function Stock() {
  const items: [string, number, boolean][] = [["Poşet", 24, true], ["Etiket", 72, false], ["Koli", 58, false], ["Fiş rulosu", 86, false]];
  return (
    <>
      <div className="relative flex h-56 items-end gap-3">
        {items.map(([n, v, low], i) => (
          <div key={n} className="flex h-full flex-1 flex-col justify-end gap-2 text-center text-sm font-semibold text-espresso">
            <span className={clsx("grow-y block rounded-t-2xl", low ? "bg-terra" : "bg-espresso")} style={{ height: `${v}%`, ...d(200 + i * 150) }} />
            {n}
          </div>
        ))}
        <span aria-hidden="true" className="absolute inset-x-0 bottom-[42%] border-t-2 border-dashed border-terra" />
      </div>
      <p className="pop mt-5 inline-block rounded-full bg-foam px-4 py-2 text-sm font-semibold text-espresso" style={d(1300)}>
        Poşet kritik seviyenin altında
      </p>
    </>
  );
}

function Hygiene() {
  const rows = [["Soğuk dolap", "3 °C"], ["Vitrin", "5 °C"], ["Derin dondurucu", "-19 °C"]];
  return (
    <ul className="space-y-3">
      {rows.map(([n, t], i) => (
        <li key={n} className="drop flex items-center gap-4 rounded-2xl bg-foam p-4 text-espresso" style={d(200 + i * 400)}>
          <Thermometer aria-hidden="true" className="size-7 shrink-0 text-terra" />
          <span className="min-w-0 flex-1 font-semibold">{n}</span>
          <span className="font-display text-2xl font-bold tabular-nums">{t}</span>
          <span className="pop flex size-7 items-center justify-center rounded-full bg-espresso text-crema" style={d(700 + i * 400)}>
            <Check size={15} strokeWidth={3} aria-hidden="true" />
          </span>
        </li>
      ))}
    </ul>
  );
}

function Training() {
  const jobs = ["Müşteri karşılama", "Ürün yerleştirme", "Kapanış"];
  const rows: [string, ("ok" | "ready" | "no")[]][] = [["Elif", ["ok", "ok", "ok"]], ["Emre", ["ok", "ready", "no"]], ["Selin", ["no", "no", "ok"]]];
  return (
    <>
      <div className="grid grid-cols-[4rem_repeat(3,1fr)] items-end gap-2 text-center text-sm font-semibold leading-tight text-espresso">
        <span />
        {jobs.map((j) => <span key={j}>{j}</span>)}
      </div>
      <ul className="mt-3 space-y-2">
        {rows.map(([n, marks], r) => (
          <li key={n} className="grid grid-cols-[4rem_repeat(3,1fr)] items-center gap-2 font-semibold text-espresso">
            {n}
            {marks.map((m, c) => (
              <span key={c} className="relative flex h-14 items-center justify-center rounded-xl bg-foam">
                {m === "ready" && <Hand aria-hidden="true" className="size-6" />}
                {m !== "no" && (
                  <span className="pop absolute inset-0 flex items-center justify-center rounded-xl bg-espresso text-crema" style={d(m === "ready" ? 2200 : 250 + (r + c) * 160)}>
                    <Check size={22} strokeWidth={3} aria-hidden="true" />
                  </span>
                )}
              </span>
            ))}
          </li>
        ))}
      </ul>
      <p className="pop mt-5 inline-flex items-center gap-2 rounded-full bg-night px-4 py-2 text-sm font-semibold text-milk" style={d(2600)}>
        <Check size={16} aria-hidden="true" className="text-crema" /> Emre ürün yerleştirmeyi de yapıyor
      </p>
    </>
  );
}

function Documents() {
  const rows: [string, string, "ok" | "soon" | "missing"][] = [["Elif Şahin", "İş sözleşmesi", "ok"], ["Deniz Koç", "İSG eğitimi, 30 gün kaldı", "soon"], ["Mert Aydın", "Hijyen eğitimi", "missing"]];
  const look = { ok: ["bg-ok text-milk", Check], soon: ["bg-crema text-espresso", Clock], missing: ["bg-terra text-milk", X] } as const;
  return (
    <ul className="space-y-3">
      {rows.map(([n, doc, state], i) => {
        const [bg, Icon] = look[state];
        return (
          <li key={n} className="drop flex items-center gap-4 rounded-2xl bg-foam p-4 text-espresso" style={d(200 + i * 300)}>
            <span className="min-w-0 flex-1">
              <span className="block font-semibold">{n}</span>
              <span className="text-sm text-muted">{doc}</span>
            </span>
            <span className={clsx("pop relative flex size-11 items-center justify-center rounded-xl", bg)} style={d(700 + i * 300)}>
              <Icon size={22} strokeWidth={3} aria-hidden="true" />
              {state === "missing" && (
                <span className="pop absolute inset-0 flex items-center justify-center rounded-xl bg-ok" style={d(2300)}>
                  <Check size={22} strokeWidth={3} aria-hidden="true" />
                </span>
              )}
            </span>
          </li>
        );
      })}
      <li className="pop inline-block rounded-full bg-night px-4 py-2 text-sm font-semibold text-milk" style={d(2700)}>Mert belgesini getirdi, işaretlendi</li>
    </ul>
  );
}

function Pulse() {
  return (
    <>
      <p className="font-display text-h3 text-espresso">Vardiyan nasıl geçti?</p>
      <div className="mt-4 grid grid-cols-5 gap-2">
        {[1, 2, 3, 4, 5].map((s, i) => (
          <span key={s} className="drop relative flex aspect-square items-center justify-center rounded-2xl bg-foam" style={d(100 + i * 80)}>
            {s === 2 && <span className="pop absolute inset-0 rounded-2xl bg-crema-soft ring-2 ring-crema" style={d(1200)} />}
            <Face score={s} className="relative size-8" />
          </span>
        ))}
      </div>
      <p className="drop mt-4 rounded-2xl bg-foam p-4 text-espresso" style={d(1600)}>
        <strong className="font-semibold">Hakan: zor.</strong> Öğlen iki kişi kaldık, yetişemedik.
      </p>
      <p className="drop mt-2 ml-8 rounded-2xl bg-night p-4 text-milk" style={d(2400)}>
        <strong className="font-semibold text-crema">Zeynep teşekkür etti.</strong> O kalabalığı iki kişi çevirdiniz, eline sağlık.
      </p>
    </>
  );
}

function Reports() {
  const people: [string, Position, number, number][] = [["Elif", "Satış", 86, 7], ["Deniz", "Depo", 90, 3], ["Mert", "Kasiyer", 82, 2], ["Emre", "Satış", 78, 0], ["Ece", "Karşılama", 70, 0]];
  const h = [184, 185, 172, 166, 142];
  return (
    <>
      <ul className="space-y-2.5">
        {people.map(([n, pos, w, over], i) => (
          <li key={n} className="grid grid-cols-[3.5rem_1fr_4rem] items-center gap-2 font-semibold text-espresso">
            {n}
            <span className="flex h-9">
              <span className="grow-x flex h-full gap-1" style={{ width: `${w}%`, ...d(200 + i * 130) }}>
                <span className={clsx("h-full flex-1 bg-tone", over ? "rounded-l-lg" : "rounded-lg")} style={toneStyle(pos)} />
                {over > 0 && <span className="h-full rounded-r-lg bg-espresso" style={{ width: `${over}%` }} />}
              </span>
            </span>
            <span className="pop text-right tabular-nums" style={d(700 + i * 130)}>{h[i]} sa</span>
          </li>
        ))}
      </ul>
      <p className="pop mt-5 inline-flex items-center gap-2 rounded-full bg-foam px-4 py-2 text-sm font-semibold text-espresso" style={d(1700)}>
        <span className="size-3 rounded bg-espresso" /> Fazla mesai
      </p>
    </>
  );
}

// Dört adım sırayla tamamlanır, sonunda ay kapanır.
function MonthEndScene() {
  const steps = [["Saatler", "Eksik yok"], ["Ekip onayı", "8 / 8 onayladı"], ["Avans ve ek ödeme", "Bekleyen talep yok"], ["Kapat", "Ödenecek toplam ₺261.440"]];
  return (
    <>
      <p className="font-display text-h3 text-espresso">Aralık 2026 kapanışı</p>
      <ol className="mt-3 space-y-2">
        {steps.map(([t, x], i) => (
          <li key={t} className="drop flex items-center gap-3 rounded-2xl bg-foam px-4 py-3 text-espresso" style={d(100 + i * 90)}>
            <span className="relative flex size-7 shrink-0 items-center justify-center rounded-full border-2 border-espresso text-sm font-bold">
              {i + 1}
              <span className="pop absolute -inset-0.5 flex items-center justify-center rounded-full bg-espresso text-crema" style={d(800 + i * 500)}>
                <Check size={15} strokeWidth={3} aria-hidden="true" />
              </span>
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-semibold">{t}</span>
              <span className="text-sm text-muted tabular-nums">{x}</span>
            </span>
          </li>
        ))}
      </ol>
      <span className="relative mt-4 flex h-12 items-center justify-center rounded-full bg-night font-semibold text-milk">
        Ayı kapat
        <span className="pop absolute inset-0 flex items-center justify-center gap-2 rounded-full bg-ok" style={d(2900)}>
          <Check size={18} strokeWidth={3} aria-hidden="true" /> Aralık kapandı
        </span>
      </span>
    </>
  );
}

// Seçilen günler dolar, kalan gün 14'ten 8'e iner.
function LeaveScene() {
  return (
    <>
      <p className="font-display text-h3 text-espresso">Ece Demirtaş</p>
      <p className="text-muted">Yıllık izin, 14–20 Aralık</p>
      <div className="mt-4 grid grid-cols-7 gap-1.5 text-center text-sm font-semibold text-espresso">
        {["Pzt", "Sal", "Çar", "Per", "Cum", "Cmt", "Paz"].map((g, i) => (
          <div key={g}>
            {g}
            <span className={clsx("relative mt-1 flex h-14 items-center justify-center rounded-xl tabular-nums", i === 6 ? "border-2 border-dashed border-line-strong text-muted" : "bg-foam")}>
              {i < 6 && <span className="pop absolute inset-0 rounded-xl bg-crema" style={d(400 + i * 180)} />}
              <span className="relative">{14 + i}</span>
            </span>
          </div>
        ))}
      </div>
      <p className="mt-1.5 text-right text-sm text-muted">Pazar sayılmaz</p>
      <div className="mt-4 flex items-end justify-between gap-3 rounded-2xl bg-foam p-4 text-espresso">
        <span>
          <span className="block text-sm text-muted">Kalan izin</span>
          <span className="pop block whitespace-nowrap font-display text-5xl font-extrabold tabular-nums" style={d(1700)}>8 gün</span>
          <span className="block text-sm text-muted tabular-nums">Onaydan önce 14 gün</span>
        </span>
        <span className="text-sm font-semibold">6 gün düşer</span>
      </div>
      <p className="pop mt-4 inline-flex items-center gap-2 rounded-full bg-night px-4 py-2 text-sm font-semibold text-milk" style={d(2400)}>
        <Check size={16} aria-hidden="true" className="text-crema" /> Onaylandı, çizelge haberdar
      </p>
    </>
  );
}

const SCENES = {
  shiftgrid: Shifts, kanban: Tasks, timeclock: Punch, pool: Swap, stock: Stock, hygiene: Hygiene,
  training: Training, documents: Documents, pulse: Pulse, reports: Reports, monthend: MonthEndScene, leave: LeaveScene,
};

export default function ModuleScene({ visual, soon }: { visual: keyof typeof SCENES; soon?: boolean }) {
  const [run, setRun] = useState(0);
  const Scene = SCENES[visual];
  return (
    <div className="rounded-[2rem] bg-milk p-5 shadow-frame sm:p-7">
      <div key={run}>
        <Scene />
      </div>
      <p className="mt-5 flex items-center justify-between gap-3 border-t border-line pt-3 text-sm text-muted">
        <span>{soon ? "Tasarım taslağı, henüz yayında değil" : "Örnek veriyle canlandırma"}</span>
        <button type="button" onClick={() => setRun((n) => n + 1)} className="inline-flex min-h-11 shrink-0 items-center gap-1.5 font-semibold text-espresso">
          <RotateCcw size={14} aria-hidden="true" /> Tekrar oynat
        </button>
      </p>
    </div>
  );
}
