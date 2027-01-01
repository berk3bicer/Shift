import clsx from "clsx";
import { Check, Minus } from "lucide-react";
import { phaseLabel } from "@/lib/modules";

// /neden-shiftle karşılaştırma tablosu. Rakip marka adı yok: kavramsal kategori.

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

// Telefonda satır ikiye bölünür: özellik üstte, iki değer altında eşit sütunda; yana kaydırma yok.
// Görünüm `grid` olunca tarayıcı tablo anlamını düşürdüğü için roller açık yazılır.
const LINE = "max-sm:grid max-sm:grid-cols-2";

export function ComparisonTable({ data }: { data: Data }) {
  return (
    <>
      <div className="relative overflow-clip rounded-xl border border-line">
        <table role="table" className="w-full border-collapse text-left max-sm:block">
          <thead role="rowgroup" className="max-sm:sticky max-sm:top-[4.25rem] max-sm:z-1 max-sm:block max-sm:bg-milk">
            <tr role="row" className={clsx("border-b border-line", LINE)}>
              <th role="columnheader" scope="col" className="px-5 py-4 text-sm font-semibold text-muted max-sm:sr-only">
                Özellik
              </th>
              {data.competitors.map((c, i) => (
                <th
                  key={c}
                  role="columnheader"
                  scope="col"
                  className={clsx("px-3 py-3 text-sm font-semibold leading-snug sm:px-5 sm:py-4", i === 0 ? "bg-foam text-espresso" : "text-muted")}
                >
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody role="rowgroup" className="max-sm:block">
            {data.rows.map((row) => (
              <tr key={row.feature} role="row" className={clsx("border-b border-line last:border-b-0", LINE)}>
                <th role="rowheader" scope="row" className="px-3 pb-1 pt-3 text-[0.9375rem] font-semibold text-espresso max-sm:col-span-2 sm:px-5 sm:py-3.5 sm:text-sm sm:font-medium">
                  {row.feature}
                </th>
                {row.values.map((v, i) => (
                  <td key={i} role="cell" className={clsx("flex min-h-9 items-center px-3 pb-2 sm:table-cell sm:px-5 sm:py-3.5", i === 0 && "sm:bg-foam")}>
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
