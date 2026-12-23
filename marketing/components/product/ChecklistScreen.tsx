import { Camera, Check } from "lucide-react";
import clsx from "clsx";
import Hand from "./Hand";
import { Card, PageHead, Pill, at } from "./parts";

// web ChecklistsBoard minyatürü. Son iki madde sahne görününce işaretlenir.
const ITEMS: { t: string; by: string; photo?: boolean }[] = [
  { t: "Espresso makinesini ısıt, ilk shot'ı çek", by: "Deniz Koç, 07:06" },
  { t: "Vitrin ve tezgahı sil", by: "Deniz Koç, 07:14", photo: true },
  { t: "Kasayı aç, bozuk para sayımı", by: "Deniz Koç, 07:20" },
  { t: "Süt ve tatlı stoklarını kontrol et", by: "Deniz Koç, 07:24" },
  { t: "Teras masalarını yerleştir", by: "Deniz Koç, 07:28", photo: true },
  { t: "Müziği ve ışıkları aç", by: "Deniz Koç, 07:30" },
];
const LATE = ITEMS.length - 3; // buraya kadar baştan işaretli

export default function ChecklistScreen() {
  return (
    <div>
      <PageHead title="Kontrol Listeleri" sub="Bugünkü listeler" />
      <Card>
        <div className="flex items-center justify-between gap-2 border-b border-line px-3 py-2.5">
          <p className="flex items-center gap-2 text-[13px] font-semibold text-[#1c1713]"><Pill tone="accent">Açılış</Pill> Açılış listesi</p>
          <span className="act act-pop" style={at(2100)}><Pill tone="ok"><Check className="size-2.5" strokeWidth={3} /> Tamamlandı</Pill></span>
        </div>
        <div className="mx-3 mt-3 h-1.5 overflow-hidden rounded-full bg-[#f5f2ee]">
          <div className="act act-grow-x h-full rounded-full bg-[#2f6b41]" style={{ ...at(300), transitionDuration: "0s, 1900ms" }} />
        </div>
        <ul className="divide-y divide-line px-3 pb-1 pt-1">
          {ITEMS.map((i, k) => {
            const anim = k >= LATE;
            const style = at(700 + (k - LATE) * 550);
            return (
              <li key={i.t} className="flex items-center gap-2.5 py-2">
                <span className="relative flex size-[18px] shrink-0 rounded-[5px] border border-[#d6cec3]">
                  <span className={clsx("absolute -inset-px flex items-center justify-center rounded-[5px] bg-[#2f6b41] text-white", anim && "act act-pop")} style={anim ? style : undefined}>
                    <Check className="size-3" strokeWidth={3.5} />
                  </span>
                  {k === ITEMS.length - 1 && <Hand at={650} />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[12px] leading-tight text-[#1c1713]">{i.t}</span>
                  <span className={clsx("block text-[10px] tabular-nums text-muted", anim && "act")} style={anim ? style : undefined}>{i.by}</span>
                </span>
                {i.photo && <Camera className="size-3.5 text-[#7f756a]" />}
              </li>
            );
          })}
        </ul>
      </Card>
    </div>
  );
}
