import { CalendarPlus, Check, ChevronRight, X } from "lucide-react";
import Hand from "./Hand";
import { Avatar, Card, GhostBtn, PageHead, Pill, PrimaryBtn, at } from "./parts";

// web TimeOffBoard (talepler) ve LeaveBalances (kalan izin) yan yana. Sahnede imleç Ece'nin talebini onaylar.
const DONE = 1400;
const OTHERS = [
  { n: "Hakan Yıldız", s: "3 yıl 2 aydır burada", d: 11 },
  { n: "Elif Şahin", s: "1 yıl 8 aydır burada", d: 9 },
  { n: "Mert Aydın", s: "6 yıl 1 aydır burada", d: 17 },
];

export default function LeaveScreen() {
  return (
    <div className="@container">
      <PageHead title="İzinler" sub="Ekibin izin taleplerini incele ve yanıtla.">
        <PrimaryBtn><CalendarPlus className="size-3" /> İzin işle</PrimaryBtn>
      </PageHead>
      <div className="grid items-start gap-2.5 @min-[34rem]:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <Card>
          <p className="border-b border-line px-3 py-2 text-[12px] font-semibold text-[#1c1713]">Talepler</p>
          <div className="flex items-start gap-2.5 p-3">
            <Avatar name="Ece Demirtaş" />
            <div className="min-w-0 flex-1">
              <div className="flex items-start justify-between gap-2">
                <p className="text-[12px] font-medium text-[#1c1713]">Ece Demirtaş</p>
                <span className="grid justify-items-end">
                  <span className="act act-out [grid-area:1/1]" style={at(DONE)}><Pill tone="warn">Bekliyor</Pill></span>
                  <span className="act act-pop [grid-area:1/1]" style={at(DONE + 100)}><Pill tone="ok">Onaylandı</Pill></span>
                </span>
              </div>
              <p className="text-[11px] tabular-nums text-muted">Yıllık izin, 14–20 Aralık, 7 gün</p>
              <p className="mt-1 text-[11px] leading-snug text-muted">6 gün düşer, 8 günü kalır. Aynı günlerde Hakan izinli.</p>
              <span className="act act-out mt-2 flex justify-end gap-1.5" style={at(DONE)}>
                <GhostBtn><X className="size-3" /> Reddet</GhostBtn>
                <PrimaryBtn className="relative bg-ok!"><Check className="size-3" /> Onayla<Hand at={DONE - 1100} /></PrimaryBtn>
              </span>
            </div>
          </div>
        </Card>
        <Card>
          <p className="border-b border-line px-3 py-2 text-[12px] font-semibold text-[#1c1713]">Kalan izin</p>
          <ul className="divide-y divide-line">
            {[{ n: "Ece Demirtaş", s: "2 yıl 4 aydır burada", d: 14 }, ...OTHERS].map((p, i) => (
              <li key={p.n} className="flex items-center gap-2.5 px-3 py-2">
                <Avatar name={p.n} />
                <span className="min-w-0 flex-1 leading-tight">
                  <span className="block text-[12px] font-medium text-[#1c1713]">{p.n}</span>
                  <span className="block text-[11px] text-muted">{p.s}</span>
                </span>
                {i === 0 ? (
                  <span className="grid justify-items-end whitespace-nowrap text-[16px] font-semibold tabular-nums text-[#1c1713]">
                    <span className="act act-out [grid-area:1/1]" style={at(DONE + 200)}>14 gün</span>
                    <span className="act act-pop [grid-area:1/1]" style={at(DONE + 300)}>8 gün</span>
                  </span>
                ) : (
                  <span className="whitespace-nowrap text-[16px] font-semibold tabular-nums text-[#1c1713]">{p.d} gün</span>
                )}
                <ChevronRight className="size-3.5 shrink-0 text-[#7f756a]" />
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  );
}
