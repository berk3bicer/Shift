import { formatNumber } from "@/lib/format";
import type { PayrollPreviewDto } from "@/lib/payroll-file";

const COLUMNS = [
  { key: "worked", short: "Gün", label: "Çalışılan gün", width: "w-9" },
  { key: "leave", short: "İzin", label: "İzin günü", width: "w-10" },
  { key: "absent", short: "Gelmedi", label: "Gelmediği gün", width: "w-14" },
  { key: "overtime", short: "Mesai", label: "Fazla mesai saati", width: "w-12" },
] as const;

// Kişi başı özet: indirmeden önce bakılacak olan. Telefonda yana kaymadan sığar.
export default function SummaryTable({ preview }: { preview: PayrollPreviewDto }) {
  const written = preview.rows.filter((r) => r.userId && r.summary);
  if (written.length === 0) return <p className="text-sm text-muted">Henüz hiçbir satıra yazılmayacak.</p>;

  return (
    <table className="w-full table-fixed border-collapse text-[13px] tabular-nums">
      <caption className="sr-only">Dosyaya yazılacak kişilerin özeti</caption>
      <thead>
        <tr className="border-b border-line text-xs text-muted">
          <th scope="col" className="py-1.5 pr-2 text-left font-medium">Kişi</th>
          {COLUMNS.map((c) => (
            <th key={c.key} scope="col" title={c.label} className={`${c.width} py-1.5 pl-2 text-right font-medium sm:w-20`}>
              <span aria-hidden="true">{c.short}</span>
              <span className="sr-only">{c.label}</span>
            </th>
          ))}
        </tr>
      </thead>
      <tbody className="divide-y divide-line">
        {written.map((r) => (
          <tr key={r.row}>
            <th scope="row" className="break-words py-2 pr-2 text-left font-medium text-ink">
              {r.label || r.name}
              {r.name && r.nameDiffers && <span className="block text-xs font-normal text-muted">{r.name}</span>}
            </th>
            {COLUMNS.map((c) => (
              <td key={c.key} className="py-2 text-right text-ink-soft">{formatNumber(r.summary![c.key])}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
