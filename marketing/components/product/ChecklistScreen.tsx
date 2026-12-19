import { Camera, Check } from "lucide-react";
import clsx from "clsx";
import { Card, PageHead, Pill } from "./parts";

const ITEMS: { t: string; done: boolean; photo?: boolean }[] = [
  { t: "Espresso makinesini ısıt, ilk shot'ı çek", done: true },
  { t: "Vitrin ve tezgahı sil", done: true, photo: true },
  { t: "Kasayı aç, bozuk para sayımı", done: true },
  { t: "Süt ve tatlı stoklarını kontrol et", done: true },
  { t: "Teras masalarını ve sandalyeleri yerleştir", done: false },
  { t: "Müziği ve ışıkları aç", done: false },
];

export default function ChecklistScreen() {
  const done = ITEMS.filter((i) => i.done).length;
  return (
    <div>
      <PageHead title="Kontrol Listeleri" sub="Bugünkü listeler" />
      <Card className="p-3">
        <div className="flex items-center justify-between">
          <p className="text-[12px] font-semibold text-[#1c1713]">Açılış listesi</p>
          <Pill tone="warn">Devam ediyor</Pill>
        </div>
        <div className="mt-2 flex items-center gap-2">
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#f5f2ee]">
            <div className="h-full rounded-full bg-[#2f6b41]" style={{ width: `${(done / ITEMS.length) * 100}%` }} />
          </div>
          <span className="text-[10px] tabular-nums text-muted">{done}/{ITEMS.length}</span>
        </div>
        <ul className="mt-2.5 divide-y divide-line">
          {ITEMS.map((i) => (
            <li key={i.t} className="flex items-center gap-2 py-1.5">
              <span
                className={clsx(
                  "flex size-4 shrink-0 items-center justify-center rounded border",
                  i.done ? "border-[#2f6b41] bg-[#2f6b41] text-white" : "border-[#d6cec3] bg-white",
                )}
              >
                {i.done && <Check className="size-3" strokeWidth={3} />}
              </span>
              <span className={clsx("flex-1 text-[11px]", i.done ? "text-muted line-through" : "text-[#1c1713]")}>{i.t}</span>
              {i.photo && <Camera className="size-3 text-[#7f756a]" />}
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
