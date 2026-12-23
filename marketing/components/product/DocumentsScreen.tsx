import { Check, Clock, X } from "lucide-react";
import clsx from "clsx";
import { Avatar, Card, PageHead, PrimaryBtn, at } from "./parts";

// web/components/documents/DocumentsBoard minyatürü. Dosya yüklenmez, yalnız var mı yok mu işaretlenir. Örnek veri.
export const DOCS = ["İş sözleşmesi", "SGK işe giriş", "Hijyen eğitimi", "İSG eğitimi"];
type State = "ok" | "soon" | "missing";
export const DOC_ROWS: [string, State[]][] = [
  ["Elif Şahin", ["ok", "ok", "ok", "ok"]],
  ["Mert Aydın", ["ok", "ok", "missing", "ok"]],
  ["Deniz Koç", ["ok", "ok", "ok", "soon"]],
  ["Ece Demirtaş", ["ok", "ok", "ok", "ok"]],
];
const LOOK = {
  ok: ["bg-ok-soft text-[#2e6a3f]", Check, "Var"],
  soon: ["bg-warn-soft text-warn-ink", Clock, "Süresi doluyor"],
  missing: ["bg-[#fcebe8] text-[#a12e23]", X, "Eksik"],
} as const;

export function StateBox({ state, delay = 0, className }: { state: State; delay?: number; className?: string }) {
  const [look, Icon] = LOOK[state];
  return (
    <span className={clsx("act act-pop flex items-center justify-center rounded-md", look, className)} style={at(delay)}>
      <Icon className="size-1/2" strokeWidth={3} />
    </span>
  );
}

export default function DocumentsScreen() {
  return (
    <div>
      <PageHead title="Belgeler" sub="Kimin hangi belgesi eksik. Bu sayfayı yalnız sen görürsün.">
        <PrimaryBtn>Belge ekle</PrimaryBtn>
      </PageHead>
      <Card className="overflow-hidden">
        <div className="grid grid-cols-[minmax(6rem,1.4fr)_repeat(4,minmax(0,1fr))] border-b border-line bg-[#f5f2ee] text-[11px] font-medium text-[#1c1713]">
          <span className="px-3 py-2 font-normal text-muted">Kişi</span>
          {DOCS.map((d) => <span key={d} className="px-1 py-2 text-center leading-tight">{d}</span>)}
        </div>
        {DOC_ROWS.map(([n, states], r) => (
          <div key={n} className="grid grid-cols-[minmax(6rem,1.4fr)_repeat(4,minmax(0,1fr))] items-center border-b border-line py-2 last:border-b-0">
            <span className="flex items-center gap-2 px-3 text-[12px] font-medium leading-tight text-[#1c1713]"><Avatar name={n} className="hidden size-6 text-[9px] sm:flex" />{n}</span>
            {states.map((s, i) => <span key={i} className="flex justify-center"><StateBox state={s} delay={200 + (r + i) * 90} className="size-7" /></span>)}
          </div>
        ))}
      </Card>
      <div className="mt-2.5 flex flex-wrap gap-x-5 gap-y-1.5 text-[11px] text-muted">
        {(["ok", "soon", "missing"] as const).map((s) => (
          <span key={s} className="flex items-center gap-1.5"><StateBox state={s} className="size-4" />{LOOK[s][2]}</span>
        ))}
      </div>
    </div>
  );
}
