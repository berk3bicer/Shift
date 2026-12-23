import { Check, Hand } from "lucide-react";
import clsx from "clsx";
import { Card, PageHead, Pill, PrimaryBtn, at } from "./parts";

// web/components/training/TrainingBoard minyatürü: beceri tablosu. "Göstermeye hazır" kutusu sahnede onaylanır.
export const SKILLS = ["Espresso çekme", "Süt köpürtme", "Kasa ve sipariş", "Kapanış"];
type Mark = "ok" | "ready" | "no" | "na";
export const SKILL_ROWS: [string, Mark[]][] = [
  ["Elif Şahin", ["ok", "ok", "ok", "ok"]],
  ["Emre Doğan", ["ok", "ready", "ok", "no"]],
  ["Selin Arslan", ["na", "na", "ok", "ok"]],
  ["Deniz Koç", ["no", "na", "no", "ok"]],
];
/** Bir kartı bilen sayısı; "hazır" olan sahnede onaylandığı için sayılır. */
export const knowers = (col: number) => SKILL_ROWS.filter(([, m]) => m[col] === "ok" || m[col] === "ready").length;
export const knowersText = (n: number) => (n === 1 ? "Tek kişi biliyor" : `${n} kişi biliyor`);

export function MarkBox({ mark, delay = 0, className }: { mark: Mark; delay?: number; className?: string }) {
  if (mark === "na") return <span className={clsx("flex items-center justify-center", className)}><span className="h-px w-3 bg-[#7f756a]" /></span>;
  return (
    <span className={clsx("relative flex items-center justify-center rounded-md border", mark === "no" ? "border-[#d6cec3] bg-white" : mark === "ready" ? "border-transparent bg-warn-soft text-warn-ink" : "border-transparent", className)}>
      {mark === "ready" && <Hand className="size-1/2" />}
      {(mark === "ok" || mark === "ready") && (
        <span className="act act-pop absolute -inset-px flex items-center justify-center rounded-md bg-[#2f6b41] text-white" style={at(delay)}>
          <Check className="size-1/2" strokeWidth={3.5} />
        </span>
      )}
    </span>
  );
}

export default function TrainingScreen() {
  return (
    <div className="@container">
      <PageHead title="Eğitim ve Beceri" sub="İşi anlatan kartlar ve kimin neyi yapabildiği">
        <PrimaryBtn>Yeni kart</PrimaryBtn>
      </PageHead>
      <div className="grid items-start gap-2.5 @min-[44rem]:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <Card className="overflow-hidden">
          <p className="border-b border-line px-3 py-2.5 text-[12px] font-semibold text-[#1c1713]">Kim ne biliyor</p>
          <div className="grid grid-cols-[minmax(5rem,1.3fr)_repeat(4,minmax(0,1fr))] border-b border-line bg-[#f5f2ee] text-[11px]">
            <span className="px-3 py-2 text-muted">Kişi</span>
            {SKILLS.map((s, i) => (
              <span key={s} className="px-1 py-2 text-center font-medium leading-tight text-[#1c1713]">
                {s}
                <span className={clsx("mt-0.5 block text-[10px] font-normal", knowers(i) === 1 ? "text-warn-ink" : "text-muted")}>{knowersText(knowers(i))}</span>
              </span>
            ))}
          </div>
          {SKILL_ROWS.map(([n, marks], r) => (
            <div key={n} className="grid grid-cols-[minmax(5rem,1.3fr)_repeat(4,minmax(0,1fr))] items-center border-b border-line py-1.5 last:border-b-0">
              <span className="px-3 text-[12px] font-medium leading-tight text-[#1c1713]">{n}</span>
              {marks.map((m, i) => <span key={i} className="flex justify-center"><MarkBox mark={m} delay={m === "ready" ? 1500 : 200 + (r + i) * 90} className="size-7" /></span>)}
            </div>
          ))}
        </Card>
        <Card className="overflow-hidden">
          <div className="border-b border-line px-3 py-2.5">
            <p className="text-[12px] font-semibold text-[#1c1713]">Espresso çekme</p>
            <p className="mt-1 flex gap-1.5"><Pill tone="neutral">Barista</Pill><Pill tone="neutral">3. günün işi</Pill></p>
          </div>
          <ol className="space-y-2 p-3 text-[12px] leading-snug text-[#3a322b]">
            {["Portafiltreyi boşalt, sil ve kurula.", "Dozu tart, dağıt ve düz bas.", "Grubu kısa süre akıt, portafiltreyi tak, hemen başlat."].map((s, i) => (
              <li key={s} className="flex gap-2"><span className="w-3 shrink-0 font-semibold tabular-nums text-[#1c1713]">{i + 1}</span>{s}</li>
            ))}
          </ol>
        </Card>
      </div>
    </div>
  );
}
