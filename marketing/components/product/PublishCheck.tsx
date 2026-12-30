import { Check } from "lucide-react";
import Hand from "./Hand";
import { GhostBtn, PrimaryBtn, at } from "./parts";

const OPEN = [
  "14 Aralık Pazartesi 10:00–18:00, Karşılama",
  "15 Aralık Salı 10:00–18:00, Karşılama",
  "17 Aralık Perşembe 10:00–18:00, Karşılama",
  "18 Aralık Cuma 12:00–20:00, Karşılama",
];
const head = "block text-[13px] font-medium";
const list = "mt-1 block text-[12px] leading-5 text-muted";

/** Yayınlamadan önceki pencere (web PublishModal). İmleç yayınlar, düğmelerin yerine sonuç yazar. */
export default function PublishCheck({ delay = 1200 }: { delay?: number }) {
  return (
    <span className="mx-auto block w-full max-w-[26rem] rounded-xl bg-white p-4 text-left text-[#1c1713] shadow-frame">
      <span className="block text-[15px] font-semibold leading-tight">Haftayı yayınla</span>
      <span className="mt-0.5 block text-[11px] tabular-nums text-muted">14–20 Aralık, 37 taslak vardiya</span>
      <span className="act mt-3 block" style={at(150)}>
        <span className={head}>Kimse yazılmamış</span>
        <span className={list}>
          {OPEN.map((l) => <span key={l} className="block tabular-nums">{l}</span>)}
        </span>
        <span className="mt-1 block text-[12px] font-medium underline underline-offset-2">2 tane daha göster</span>
      </span>
      <span className="act mt-3 block" style={at(400)}>
        <span className={head}>İzinli ya da müsait değil</span>
        <span className={list}>Selin Arslan, 16 Aralık Çarşamba 16:00–23:00: o gün müsait değil</span>
        <span className="mt-2 block text-[11px] text-muted">Bunlar yayınlamana engel değil.</span>
      </span>
      <span className="act mt-3 block border-t border-line pt-3" style={at(650)}>
        <span className={head}>7 kişiye haber gidecek</span>
        <span className={list}>Deniz Koç, Elif Şahin, Emre Doğan, Hakan Yıldız, Mert Aydın, Selin Arslan, Zeynep Ateş</span>
      </span>
      <span className="mt-4 grid">
        <span className="act act-out flex flex-wrap items-center justify-end gap-1.5 [grid-area:1/1]" style={at(delay + 1250)}>
          <GhostBtn className="h-9! text-[12px]!">Vazgeç</GhostBtn>
          <PrimaryBtn className="relative h-9! text-[12px]!">37 vardiyayı yayınla<Hand at={delay} /></PrimaryBtn>
        </span>
        <span className="act flex min-h-9 items-center justify-center gap-1.5 rounded-md bg-ok-soft px-3 py-1 text-[12px] font-medium text-[#2e6a3f] [grid-area:1/1]" style={at(delay + 1400)}>
          <Check className="size-3.5 shrink-0" strokeWidth={3} /> Yayınlandı, 7 kişiye haber gitti
        </span>
      </span>
    </span>
  );
}
