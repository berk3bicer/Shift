"use client";

import { useState, type CSSProperties } from "react";
import clsx from "clsx";
import Pricing from "@/components/Pricing";
import { Container } from "@/components/ui";
import { PRICING } from "@/lib/content";
import Words from "@/components/cine/Words";
import Shell from "@/components/openings/Shell";

// /fiyatlar açılışı: ekip sayısını sürükle, dev fiyat ve uyan paket değişsin.
export default function PlanPicker() {
  const [n, setN] = useState(8);
  const plan = n <= 10 ? PRICING[0] : n <= 30 ? PRICING[1] : PRICING[2];

  return (
    <>
      <Shell className="stage bg-terra">
        <Container className="py-14 text-milk sm:py-20">
          <h1 className="max-w-[14ch] break-words font-display text-mega">
            <Words text="Ekibin kaç kişi?" />
          </h1>
          <p className="anim-enter mt-5 max-w-[52ch] text-lead" style={{ animationDelay: "300ms" }}>
            Fiyat şube başına ve aylık. Kişi başı ücret, gizli kalem, zorunlu üst paket yok.
          </p>
          <div className="mt-10 grid items-end gap-8 lg:grid-cols-[minmax(0,1fr)_auto]">
            <div className="min-w-0">
              <p aria-hidden="true" className="font-display text-7xl font-extrabold tabular-nums sm:text-8xl">
                {n > 39 ? "40+" : n}
                <span className="ml-3 text-2xl font-bold">kişi</span>
              </p>
              <input
                type="range"
                min={1}
                max={40}
                value={n}
                onChange={(e) => setN(Number(e.target.value))}
                aria-label="Ekipteki kişi sayısı"
                aria-valuetext={`${n} kişi, ${plan.name} paketi, ayda ${plan.price} TL`}
                className="team-range mt-4 w-full"
                style={{ "--v": `${((n - 1) / 39) * 100}%` } as CSSProperties}
              />
              <div aria-hidden="true" className="mt-2 flex justify-between text-sm font-semibold">
                {PRICING.slice(0, 3).map((p) => (
                  <span key={p.name} className={clsx("rounded-full px-3 py-1", p.name === plan.name && "bg-milk text-espresso")}>
                    {p.name}
                  </span>
                ))}
              </div>
            </div>
            <div key={plan.name} className="pop rounded-[2rem] bg-milk p-6 text-espresso sm:p-8 lg:min-w-[20rem]">
              <p className="text-base font-semibold">{plan.name}</p>
              <p className="mt-1 font-display text-7xl font-extrabold tabular-nums tracking-[-0.04em] sm:text-8xl">{plan.price}</p>
              <p className="text-base font-semibold">TL / ay, şube başına</p>
            </div>
          </div>
        </Container>
      </Shell>
      <div className="h-6" />
      <Pricing hideHeader suggested={plan.name} />
    </>
  );
}
