import { Check, Download } from "lucide-react";
import clsx from "clsx";
import Hand from "./Hand";
import { PAY, gross, payable, tl } from "./month";
import { Avatar, Card, GhostBtn, PageHead, Pill, PrimaryBtn, StatCard, at } from "./parts";

// web PayrollBoard + CloseSteps minyatürü. Sahnede imleç "Ayı kapat"a basar, satırlar sırayla kapanır.
const sum = (f: (r: (typeof PAY)[number]) => number) => PAY.reduce((t, r) => t + f(r), 0);
const GRID =
  "grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-2 px-3 @min-[34rem]:grid-cols-[minmax(0,1.5fr)_4.25rem_minmax(0,0.7fr)_minmax(0,0.8fr)_minmax(0,1.2fr)_minmax(0,0.85fr)]";
const WIDE = "hidden @min-[34rem]:block";
const CLOSE = 1400; // imleç basar

function Step({ title, done, children }: { title: string; done?: boolean; children: React.ReactNode }) {
  return (
    <div className="bg-white px-3 py-2.5">
      <p className="flex items-center gap-1 text-[11px] font-semibold text-[#1c1713]">
        {title}
        {done && <Check className="size-3 text-ok" strokeWidth={3} />}
      </p>
      <div className="mt-1 text-[11px] leading-snug tabular-nums text-muted">{children}</div>
    </div>
  );
}

/** Kapanmadan önceki ve sonraki hâl aynı yerde durur. */
function Swap({ at: ms, before, after, className }: { at: number; before: React.ReactNode; after: React.ReactNode; className?: string }) {
  return (
    <span className={clsx("grid", className)}>
      <span className="act act-out [grid-area:1/1]" style={at(ms)}>{before}</span>
      <span className="act act-pop [grid-area:1/1]" style={at(ms + 80)}>{after}</span>
    </span>
  );
}

export default function PayrollScreen() {
  return (
    <div className="@container">
      <PageHead title="Bordro" sub="Aralık 2026">
        <GhostBtn><Download className="size-3" /> CSV indir</GhostBtn>
      </PageHead>
      <Card className="mb-2.5 overflow-hidden">
        <p className="border-b border-line px-3 py-2 text-[12px] font-semibold text-[#1c1713]">Aralık 2026 kapanışı</p>
        <div className="grid grid-cols-2 gap-px bg-line @min-[34rem]:grid-cols-4">
          <Step title="Saatler" done>Eksik yok</Step>
          <Step title="Ekip onayı" done>{PAY.length} / {PAY.length} onayladı</Step>
          <Step title="Avans ve ek ödeme" done>Bekleyen talep yok</Step>
          <Step title="Kapat">
            <Swap
              at={CLOSE}
              before={
                <PrimaryBtn className="relative bg-ok!"><Check className="size-3" /> Ayı kapat<Hand at={CLOSE - 1100} /></PrimaryBtn>
              }
              after={<span className="inline-flex h-7 items-center gap-1 font-medium text-[#2e6a3f]"><Check className="size-3" strokeWidth={3} /> Ay kapandı</span>}
            />
          </Step>
        </div>
      </Card>
      <Card className="mb-2.5 grid grid-cols-3 divide-x divide-line">
        <StatCard label="Toplam saat" value={`${sum((r) => r.reg + r.ot)} sa`} />
        <StatCard label="Ödenecek toplam" value={tl(sum(payable))} />
        <div className="px-2 py-2.5 @min-[20rem]:px-3">
          <p className="text-[11px] text-muted">Ayı kapanan</p>
          <Swap
            at={CLOSE + 900}
            className="mt-0.5 whitespace-nowrap text-[0.8125rem] font-semibold tabular-nums leading-tight text-[#1c1713] @min-[20rem]:text-[16px]"
            before={`0 / ${PAY.length}`}
            after={`${PAY.length} / ${PAY.length}`}
          />
        </div>
      </Card>
      <Card className="overflow-hidden">
        <div className={clsx(GRID, "border-b border-line bg-[#f5f2ee] py-1.5 text-[10px] font-medium text-muted")}>
          <span>Personel</span>
          <span className={WIDE}>Durum</span>
          <span className={clsx(WIDE, "text-right")}>Toplam saat</span>
          <span className={clsx(WIDE, "text-right")}>Brüt</span>
          <span className="text-right">Ek ve kesinti</span>
          <span className="text-right">Ödenecek</span>
        </div>
        <ul className="divide-y divide-line">
          {PAY.map((r, k) => (
            <li key={r.n} className={clsx(GRID, "py-2 text-[11px] tabular-nums text-muted")}>
              <span className="flex items-center gap-2 font-medium leading-tight text-[#1c1713]">
                <Avatar name={r.n} className="size-6 text-[9px] @max-[20rem]:hidden" /> {r.n}
              </span>
              <span className={WIDE}>
                <Swap at={CLOSE + 150 + k * 180} before={<Pill>Taslak</Pill>} after={<Pill tone="ok">Kapandı</Pill>} />
              </span>
              <span className={clsx(WIDE, "text-right")}>{r.reg + r.ot} sa</span>
              <span className={clsx(WIDE, "text-right")}>{tl(gross(r))}</span>
              <span className="text-right leading-tight">
                {r.plus || r.minus ? (
                  <>
                    {r.plus > 0 && <span className="inline-block whitespace-nowrap">+{tl(r.plus).slice(1)}</span>}
                    {r.plus > 0 && r.minus > 0 && " / "}
                    {r.minus > 0 && <span className="inline-block whitespace-nowrap">−{tl(r.minus).slice(1)}</span>}
                  </>
                ) : (
                  <span className="text-[#7f756a]">—</span>
                )}
              </span>
              <span className="text-right font-semibold text-[#1c1713]">{tl(payable(r))}</span>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
