import { Download, Printer } from "lucide-react";
import clsx from "clsx";
import { DAYS, INITIAL } from "../planner";
import { PAY } from "./month";
import { Card, GhostBtn, PageHead, at } from "./parts";

// web TimesheetBoard minyatürü: kişi satırları, gün sütunları, sağda toplam. 7–13 Aralık deneme çizelgesiyle aynı,
// öteki günler aynı haftalık düzen. Dar kapta gün sütunu azalır; ad ve toplam kalır.
const DATES = Array.from({ length: 14 }, (_, i) => i + 1); // 1 Aralık 2026 salı
const weekday = (d: number) => (d + 7) % 7; // 0 = pazartesi (7 Aralık)
const LEAVE: Record<string, number> = { "Selin Arslan": 3, "Ece Demirtaş": 14 };

function cell(who: string, d: number) {
  if (LEAVE[who] === d) return "Yİ";
  const s = INITIAL.find((x) => x.who === who && x.day === weekday(d));
  return s ? (s.to - s.from).toFixed(2).replace(".", ",") : "";
}

const GRID =
  "grid grid-cols-[minmax(0,1fr)_repeat(2,2.1rem)_3.5rem] @min-[17rem]:grid-cols-[minmax(0,1fr)_repeat(4,2.1rem)_3.5rem] @min-[28rem]:grid-cols-[minmax(6.5rem,1fr)_repeat(7,minmax(0,2.4rem))_4rem] @min-[42rem]:grid-cols-[minmax(6.75rem,1.6fr)_repeat(14,minmax(0,1fr))_3.75rem]";
const show = (i: number) => (i < 2 ? "flex" : i < 4 ? "hidden @min-[17rem]:flex" : i < 7 ? "hidden @min-[28rem]:flex" : "hidden @min-[42rem]:flex");
const weekend = (d: number) => weekday(d) > 4;

/** `approve`: Elif'in onayı sahnede o anda gelir. */
export default function TimesheetScreen({ approve }: { approve?: number }) {
  const approved = <span className="font-medium text-[#2e6a3f]">Onayladı</span>;
  return (
    <div className="@container">
      <PageHead title="Puantaj Cetveli" sub="Aralık 2026">
        <GhostBtn className="hidden! @min-[28rem]:inline-flex!"><Download className="size-3" /> Excel indir</GhostBtn>
        <GhostBtn className="hidden! @min-[28rem]:inline-flex!"><Printer className="size-3" /> Yazdır</GhostBtn>
      </PageHead>
      <Card className="overflow-hidden">
        <div className={clsx(GRID, "border-b border-line bg-[#f5f2ee] text-[10px] font-medium text-muted")}>
          <span className="flex items-center px-2 py-1.5">Personel</span>
          {DATES.map((d, i) => (
            <span key={d} className={clsx(show(i), "flex-col items-center justify-center py-1.5 leading-tight")}>
              <span className="text-[#1c1713]">{d}</span>
              <span className="font-normal">{DAYS[weekday(d)].short}</span>
            </span>
          ))}
          <span className="flex items-center justify-end border-l border-line px-2 text-right leading-tight">Toplam saat</span>
        </div>
        <ul className="divide-y divide-line">
          {PAY.map((p) => (
            <li key={p.n} className={clsx(GRID, "text-[11px] tabular-nums")}>
              <span className="flex flex-col justify-center px-2 py-1.5 leading-tight whitespace-nowrap">
                <span className="font-medium text-[#1c1713]">{p.n}</span>
                {p.n === "Elif Şahin" && approve !== undefined ? (
                  <span className="grid text-[10px]">
                    <span className="act act-out text-muted [grid-area:1/1]" style={at(approve)}>Onayı bekleniyor</span>
                    <span className="act act-pop origin-left [grid-area:1/1]" style={at(approve + 100)}>{approved}</span>
                  </span>
                ) : (
                  <span className="text-[10px]">{approved}</span>
                )}
              </span>
              {DATES.map((d, i) => {
                const text = cell(p.n, d);
                return (
                  <span key={d} className={clsx(show(i), "min-h-10 items-center justify-center text-[10px] text-[#1c1713]", weekend(d) && "bg-[#f5f2ee]")}>
                    {text === "Yİ" ? <span className="rounded bg-[#e8eef6] px-1 text-[#0f4c81]">Yİ</span> : text}
                  </span>
                );
              })}
              <span className="flex items-center justify-end border-l border-line px-2 text-[11px] font-semibold text-[#1c1713]">{p.reg + p.ot},00</span>
            </li>
          ))}
        </ul>
      </Card>
      <p className="mt-2 text-[10px] text-muted">Günler saat olarak yazılır. Yİ: yıllık izin.</p>
    </div>
  );
}
