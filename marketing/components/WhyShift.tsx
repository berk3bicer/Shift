import { Check, Minus } from "lucide-react";
import { WHY_CARDS, COMPARISON } from "@/lib/content";
import { phaseLabel } from "@/lib/modules";
import { Section, SectionHeading } from "./ui";

// Neden Shiftle. Rakip marka adı yok: kavramsal kategoriler.
// ComparisonTable hem landing'de (COMPARISON) hem /neden-shift'te (COMPARISON_FULL) kullanılır.

type Data = { competitors: string[]; rows: { feature: string; values: string[] }[]; footnote: string };

function Cell({ value, isShiftle }: { value: string; isShiftle: boolean }) {
  if (value === "full") {
    return (
      <span className="inline-flex items-center gap-1.5 text-sm">
        <Check size={16} strokeWidth={2.5} aria-hidden="true" className={isShiftle ? "text-ok" : "text-espresso"} />
        <span className="sr-only">Var</span>
      </span>
    );
  }
  if (value === "none") {
    return (
      <span className="inline-flex items-center text-muted">
        <Minus size={16} aria-hidden="true" />
        <span className="sr-only">Yok</span>
      </span>
    );
  }
  const label = value === "partial" ? "kısmi" : phaseLabel(value);
  return <span className={`text-sm ${isShiftle ? "font-semibold text-espresso" : "text-muted"}`}>{label}</span>;
}

export function ComparisonTable({ data }: { data: Data }) {
  return (
    <>
      <div className="relative overflow-x-auto rounded-xl border border-line">
        <table className="w-full min-w-[560px] border-collapse text-left">
          <thead>
            <tr className="border-b border-line">
              <th scope="col" className="px-5 py-4 text-sm font-semibold text-muted">
                Özellik
              </th>
              {data.competitors.map((c, i) => (
                <th
                  key={c}
                  scope="col"
                  className={`px-5 py-4 text-sm font-semibold ${i === 0 ? "bg-foam text-espresso" : "text-muted"}`}
                >
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.rows.map((row) => (
              <tr key={row.feature} className="border-b border-line last:border-b-0">
                <th scope="row" className="px-5 py-3.5 text-sm font-medium text-espresso">
                  {row.feature}
                </th>
                {row.values.map((v, i) => (
                  <td key={i} className={`px-5 py-3.5 ${i === 0 ? "bg-foam" : ""}`}>
                    <Cell value={v} isShiftle={i === 0} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 max-w-[72ch] text-sm text-muted">{data.footnote}</p>
    </>
  );
}

export default function WhyShift() {
  return (
    <Section id="neden">
      <SectionHeading
        title="Çoğu araç bir parçayı çözer. Shiftle bütününü."
        lead="Ya sadece vardiya ya sadece satış. Shiftle ikisinin arasında kalan ekip operasyonunu tek yerde toplar: vardiya, görev, giriş-çıkış, mesai, hijyen defteri. Stok yol haritasında. İş Kanunu, KVKK ve kafe diliyle, baştan Türkiye için kuruldu."
      />
      <dl className="mt-14 grid overflow-hidden rounded-xl border border-line sm:grid-cols-2 lg:grid-cols-4">
        {WHY_CARDS.map((c) => (
          <div key={c.title} className="border-b border-line p-6 last:border-b-0 sm:border-r sm:last:border-r-0 lg:border-b-0">
            <dt className="font-display text-lg font-bold text-espresso">{c.title}</dt>
            <dd className="mt-2 text-sm leading-relaxed text-muted">{c.detail}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-10">
        <ComparisonTable data={COMPARISON} />
      </div>
    </Section>
  );
}
