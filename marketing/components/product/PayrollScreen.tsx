import { Check, Download } from "lucide-react";
import clsx from "clsx";
import Hand from "./Hand";
import { Avatar, Card, GhostBtn, PageHead, Pill, PrimaryBtn, StatCard, at } from "./parts";

// web PayrollBoard minyatürü. Örnek tutarlar: saat ücreti ₺200, gece farkı saatte ₺40 (Compliance fişiyle aynı).
const ROWS = [
  { n: "Elif Şahin", reg: 172, ot: 12, night: 16 },
  { n: "Mert Aydın", reg: 168, ot: 4 },
  { n: "Deniz Koç", reg: 176, ot: 9 },
  { n: "Selin Arslan", reg: 160, ot: 0 },
  { n: "Emre Doğan", reg: 164, ot: 2 },
];
const tl = (n: number) => `₺${String(n).replace(/\B(?=(\d{3})+$)/g, ".")}`;
const gross = (r: { reg: number; ot: number; night?: number }) => r.reg * 200 + r.ot * 300 + (r.night ?? 0) * 40;
const sum = (f: (r: (typeof ROWS)[number]) => number) => ROWS.reduce((t, r) => t + f(r), 0);
const GRID = "grid grid-cols-[1.5fr_0.8fr_0.9fr] items-center gap-2 px-3 @min-[28rem]:grid-cols-[1.5fr_0.7fr_0.8fr_0.7fr_0.9fr_0.9fr]";

export default function PayrollScreen() {
  return (
    <div className="@container">
      <PageHead title="Bordro" sub="Aralık 2026">
        <GhostBtn className="hidden! @min-[28rem]:inline-flex!"><Download className="size-3" /> CSV indir</GhostBtn>
        <PrimaryBtn className="relative">Tümünü onayla<Hand at={300} /></PrimaryBtn>
      </PageHead>
      <Card className="mb-2.5 grid grid-cols-3 divide-x divide-line">
        <StatCard label="Toplam saat" value={`${sum((r) => r.reg + r.ot)} sa`} />
        <StatCard label="Fazla mesai" value={`${sum((r) => r.ot)} sa`} hint="%50 zamlı" />
        <StatCard label="Toplam tutar" value={tl(sum(gross))} hint="Brüt" />
      </Card>
      <Card className="overflow-hidden">
        <div className={clsx(GRID, "border-b border-line bg-[#f5f2ee] py-1.5 text-[10px] font-medium text-muted")}>
          <span>Personel</span>
          <span className="hidden text-right @min-[28rem]:block">Normal</span>
          <span className="text-right">Fazla mesai</span>
          <span className="hidden text-right @min-[28rem]:block">Toplam</span>
          <span className="text-right">Brüt tutar</span>
          <span className="hidden text-right @min-[28rem]:block">Durum</span>
        </div>
        <ul className="divide-y divide-line">
          {ROWS.map((r, k) => (
            <li key={r.n} className={clsx(GRID, "py-2 text-[11px] tabular-nums text-muted")}>
              <span className="flex items-center gap-2 font-medium text-[#1c1713]"><Avatar name={r.n} /> {r.n}</span>
              <span className="hidden text-right @min-[28rem]:block">{r.reg} sa</span>
              <span className={clsx("text-right", r.ot > 0 && "font-semibold text-warn-ink")}>{r.ot} sa</span>
              <span className="hidden text-right @min-[28rem]:block">{r.reg + r.ot} sa</span>
              <span className="text-right font-medium text-[#1c1713]">{tl(gross(r))}</span>
              <span className="act act-pop hidden justify-end @min-[28rem]:flex" style={at(1500 + k * 140)}><Pill tone="ok"><Check className="size-2.5" strokeWidth={3} /> Onaylandı</Pill></span>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
