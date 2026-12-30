import type { ReactNode } from "react";
import { Check, MoonStar } from "lucide-react";
import Hand from "./Hand";
import { Card, PrimaryBtn, at } from "./parts";

const row = "act flex items-center gap-2.5 px-3 py-2";

function Done({ children, ms }: { children: ReactNode; ms: number }) {
  return (
    <span className={`${row} text-[12px] text-muted`} style={at(ms)}>
      <Check className="size-3.5 shrink-0 text-ok" strokeWidth={2.5} />
      {children}
    </span>
  );
}

function Open({ title, ms, children }: { title: string; ms: number; children: ReactNode }) {
  return (
    <span className={`${row} items-start!`} style={at(ms)}>
      <span className="mt-1.5 flex size-3.5 shrink-0 justify-center"><span className="size-2 rounded-full bg-crema" /></span>
      <span className="block min-w-0 flex-1">
        <span className="block text-[12.5px] font-semibold">{title}</span>
        {children}
      </span>
    </span>
  );
}

/** Günü kapat (web DayCloseBoard). İmleç kapatır, düğmenin yerine kimin kapattığı yazar. */
export default function DayClose({ compact, delay = 1000 }: { compact?: boolean; delay?: number }) {
  return (
    <span className="mx-auto block w-full max-w-[26rem] text-left text-[#1c1713]">
      <span className="block text-[16px] font-semibold leading-tight tracking-[-0.01em]">2 iş açık</span>
      <Card className="mt-2 divide-y divide-line">
        <Done ms={100}>Herkes çıkış yapmış</Done>
        <Done ms={200}>Listeler tamam</Done>
        {!compact && <Done ms={300}>Onay bekleyen saat yok</Done>}
        <Open title="Bitmeyen görevler" ms={450}>
          <span className="mt-0.5 flex flex-wrap justify-between gap-x-3 text-[12px] text-[#3a322b]">
            <span>Vitrini yenile</span>
            <span className="text-muted">Selin Arslan</span>
          </span>
          <span className="mt-1.5 flex items-center gap-2 text-[12px]">
            <span className="flex size-4 shrink-0 items-center justify-center rounded bg-[#2e1e16] text-[#fbf4ea]"><Check className="size-3" strokeWidth={3} /></span>
            Yarına taşı
          </span>
        </Open>
        <Open title="Açık arıza ve biten ürünler" ms={600}>
          <span className="mt-0.5 block text-[12px] text-[#3a322b]">Depo rafının vidası gevşek</span>
        </Open>
      </Card>
      {!compact && (
        <span className="mt-3 block">
          <span className="block text-[12px] font-medium">Yarına not</span>
          <span className="mt-1 block rounded-md border border-[#d6cec3] bg-white px-2.5 py-2 text-[12px] leading-snug">Teslimat 09:00&apos;da, depo kapısı açık olsun.</span>
        </span>
      )}
      <span className="mt-3 grid">
        <span className="act act-out [grid-area:1/1]" style={at(delay + 1250)}>
          <PrimaryBtn className="relative h-10! w-full text-[12.5px]!"><MoonStar className="size-3.5" /> Günü kapat<Hand at={delay} /></PrimaryBtn>
        </span>
        <span className="act flex min-h-10 items-center justify-center gap-1.5 rounded-md bg-ok-soft px-3 py-1 text-[12px] font-medium tabular-nums text-[#2e6a3f] [grid-area:1/1]" style={at(delay + 1400)}>
          <Check className="size-3.5 shrink-0" strokeWidth={3} /> Zeynep Ateş 23:10&apos;da kapattı
        </span>
      </span>
    </span>
  );
}
