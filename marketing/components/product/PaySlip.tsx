import clsx from "clsx";
import { at } from "./parts";

// Elif Şahin'in Aralık hesap pusulası (web PaySlipModal). Rakamlar product/month.ts ile aynı.
const WORK = [
  { label: "Normal çalışma", detail: "172 saat × ₺200,00", amount: "₺34.400,00" },
  { label: "Fazla mesai", detail: "Haftalık 45 saati aşan 12 saat, %50 zamlı × ₺300,00", amount: "₺3.600,00" },
  { label: "Gece çalışması", detail: "16 saat × ₺40,00", amount: "₺640,00" },
];
const ITEMS = [
  { label: "Ek ödeme", detail: "Prim, 18 Ara", amount: "+₺1.500,00" },
  { label: "Avans", detail: "5 Ara", amount: "−₺3.000,00" },
];

function Line({ label, detail, amount, delay, strong }: { label: string; detail?: string; amount: string; delay: number; strong?: boolean }) {
  return (
    <div className="act flex items-baseline justify-between gap-4 py-3 sm:gap-6" style={at(delay)}>
      <div className="min-w-0">
        <dt className={clsx("text-[0.9375rem] text-espresso", strong ? "font-semibold" : "font-medium")}>{label}</dt>
        {detail && <dd className="mt-0.5 text-sm text-muted">{detail}</dd>}
      </div>
      <dd className={clsx("shrink-0 text-[0.9375rem] tabular-nums text-espresso", strong ? "font-semibold" : "font-medium")}>{amount}</dd>
    </div>
  );
}

export default function PaySlip() {
  return (
    <>
      <div className="flex items-start justify-between gap-4 border-b border-line pb-5">
        <div>
          <p className="text-lg font-semibold text-espresso">Elif Şahin</p>
          <p className="text-sm text-muted">Satış, hesap pusulası</p>
        </div>
        <p className="text-sm font-medium text-muted">Aralık 2026</p>
      </div>
      <dl className="divide-y divide-line">
        {WORK.map((r, i) => <Line key={r.label} {...r} delay={200 + i * 300} />)}
        <Line label="Brüt" amount="₺38.640,00" delay={1100} strong />
        {ITEMS.map((r, i) => <Line key={r.label} {...r} delay={1400 + i * 300} />)}
      </dl>
      <div className="flex items-baseline justify-between gap-4 border-t-2 border-espresso pt-5">
        <p className="text-base font-semibold text-espresso">Ödenecek</p>
        <p className="act act-pop text-2xl font-bold tabular-nums tracking-[-0.02em] text-espresso" style={at(2100)}>₺37.140,00</p>
      </div>
      <p className="mt-4 text-xs text-muted">Örnek hesap. Vergi ve SGK bu tutarda yok.</p>
    </>
  );
}
