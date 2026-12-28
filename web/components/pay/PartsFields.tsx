import { partsPreview } from "@/lib/pay";
import { Field, Select } from "@/components/ui";

/** Avans taksiti: sayı ve hangi aya ne düşeceği. */
export default function PartsFields({
  id,
  amount,
  month,
  parts,
  onChange,
}: {
  id: string;
  amount: number | null;
  month: string;
  parts: number;
  onChange: (parts: number) => void;
}) {
  return (
    <Field label="Taksit" htmlFor={id}>
      <Select id={id} value={parts} onChange={(e) => onChange(Number(e.target.value))}>
        {Array.from({ length: 12 }, (_, i) => i + 1).map((n) => (
          <option key={n} value={n}>{n === 1 ? "Tek seferde" : `${n} taksit`}</option>
        ))}
      </Select>
      {parts > 1 && amount !== null && (
        <p aria-live="polite" className="text-xs tabular-nums text-muted">
          {partsPreview(amount, month, parts) || "Tutar bu kadar taksite bölünemez."}
        </p>
      )}
    </Field>
  );
}
