"use client";

import { Button, Select } from "@/components/ui";
import { personLabel, type PayrollPerson, type PayrollPreviewDto, type RowChoice } from "@/lib/payroll-file";

type Row = PayrollPreviewDto["rows"][number];

// Sorulacak satırlar: eşleşmeyen, uyarılı ya da elle karar verilen. Dosyadaki ad ve nedeni yazar.
export default function RowQuestions({
  rows,
  others,
  people,
  onChoose,
}: {
  rows: Row[];
  others: PayrollPreviewDto["missingPeople"]; // henüz satırı olmayanlar
  people: PayrollPerson[];
  onChoose: (choices: Record<string, RowChoice>) => void;
}) {
  if (rows.length === 0) return null;
  const stale = rows.filter((r) => !r.userId && r.stale && r.action !== "clear");

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-medium text-ink">Bu satırlara bak</p>
        {stale.length > 1 && (
          <Button type="button" variant="secondary" size="sm" onClick={() => onChoose(Object.fromEntries(stale.map((r) => [r.row, { action: "clear" }])))}>
            Hepsini boşalt
          </Button>
        )}
      </div>
      <ul className="divide-y divide-line">
        {rows.map((r) => {
          const mine = r.userId ? people.find((p) => p.userId === r.userId) : undefined;
          const value = r.userId ?? (r.action ? `:${r.action}` : r.stale ? "" : ":skip");
          return (
            <li key={r.row} className="grid gap-1.5 py-2.5 sm:grid-cols-[minmax(0,1fr)_18rem] sm:items-center sm:gap-4">
              <label htmlFor={`row-${r.row}`} className="min-w-0 break-words text-sm text-ink">
                {r.label || `${r.row}. satır`}
                {r.note && <span className="block text-[13px] text-warning-ink">{r.note}</span>}
                {!r.userId && r.stale && !r.action && <span className="block text-[13px] text-muted">Satırda eski rakam var.</span>}
              </label>
              <Select
                id={`row-${r.row}`}
                value={value}
                onChange={(e) => {
                  const next = e.target.value;
                  if (!next) return;
                  onChoose({ [r.row]: next === ":clear" ? { action: "clear" } : next === ":keep" ? { action: "keep" } : next === ":skip" ? {} : { userId: next } });
                }}
              >
                {value === "" && <option value="">Seç</option>}
                {r.stale || r.action === "clear" ? (
                  <>
                    <option value=":clear">Boşalt</option>
                    <option value=":keep">Olduğu gibi bırak</option>
                  </>
                ) : (
                  <option value=":skip">Bu satıra yazma</option>
                )}
                {mine && <option value={mine.userId}>{personLabel(mine)}</option>}
                {others.filter((p) => p.userId !== r.userId).map((p) => <option key={p.userId} value={p.userId}>{personLabel(p)}</option>)}
              </Select>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
