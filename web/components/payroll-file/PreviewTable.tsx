import { cn } from "@/lib/cn";
import { dayOf, fieldLabel, type CellValue, type PayrollPreviewDto } from "@/lib/payroll-file";

const NAME_FIELDS = ["name", "firstName", "lastName"];
const text = (v: CellValue | undefined, separator: string) =>
  typeof v === "number" ? String(v).replace(".", separator) : v ?? "";

// Dosyanın dolmuş hâli: yazılacak hücreler vurgulu, ötekiler dosyadaki gibi. Ad sütunu sabit.
export default function PreviewTable({ preview, separator }: { preview: PayrollPreviewDto; separator: string }) {
  // Ad zaten sabit sütunda; yazılmayacaksa bir daha gösterme.
  const columns = preview.columns.filter((c) => !NAME_FIELDS.includes(c.field) || preview.rows.some((r) => String(c.index) in r.values));

  return (
    <div className="relative max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label="Doldurulacak tablo, yana kaydırılır">
      <table className="border-separate border-spacing-0 text-left text-[13px] tabular-nums">
        <caption className="sr-only">Dosyaya yazılacaklar; vurgulu hücreler yazılır</caption>
        <thead>
          <tr>
            <th scope="col" className="sticky left-0 z-10 w-28 border-b border-r border-line bg-subtle px-3 py-2 text-xs font-medium text-muted sm:w-48">Ad soyad</th>
            {columns.map((c) => {
              const day = dayOf(c.field);
              return (
                <th key={c.index} scope="col" title={c.header ?? fieldLabel(c.field)} className={cn("border-b border-line bg-subtle py-2 text-center align-bottom text-xs font-medium text-muted", day ? "min-w-8 px-0.5" : "min-w-20 max-w-32 px-2")}>
                  {day ?? c.header ?? fieldLabel(c.field)}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {preview.rows.map((r) => (
            <tr key={r.row}>
              <th scope="row" className="sticky left-0 z-10 w-28 max-w-28 break-words border-b border-r border-line bg-surface px-3 py-2 font-medium text-ink sm:w-48 sm:max-w-48">
                {r.label || r.name || `${r.row}. satır`}
                {r.name && r.nameDiffers && <span className="block text-xs font-normal text-muted">{r.name}</span>}
                {!r.userId && <span className="block text-xs font-normal text-warning-ink">Yazılmayacak</span>}
              </th>
              {columns.map((c) => {
                const key = String(c.index);
                const writes = key in r.values;
                return (
                  <td key={c.index} className={cn("border-b border-line px-1 py-2 text-center", writes ? "bg-accent-soft font-medium text-ink" : "text-muted")}>
                    {writes && <span className="sr-only">yazılacak: </span>}
                    {writes && r.values[key] === null ? <span className="text-xs text-muted">boşalır</span> : text(writes ? r.values[key] : r.current[key], separator)}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
