import { formatDuration } from "@/lib/format";

const signed = (minutes: number) => `${minutes < 0 ? "−" : "+"}${formatDuration(Math.abs(minutes))}`;

// Sayılan sürenin dökümü (puantaj ve Saatlerim); kapalıyken satırı büyütmez.
export default function HoursBreakdown({ lines, total, end = false }: { lines: { label: string; minutes: number }[]; total: number; end?: boolean }) {
  return (
    <details className="group/how text-xs text-muted">
      <summary className={`-my-2.5 flex min-h-10 cursor-pointer list-none items-center underline underline-offset-4 group-open/how:mb-0 desk:my-0 desk:min-h-4 [&::-webkit-details-marker]:hidden ${end ? "justify-end" : ""}`}>
        Nasıl hesaplandı
      </summary>
      <dl className={`mt-1 w-56 max-w-full space-y-0.5 whitespace-normal text-left tabular-nums ${end ? "ml-auto" : ""}`}>
        {lines.map((l, i) => (
          <div key={l.label} className="flex justify-between gap-3">
            <dt>{l.label}</dt>
            <dd className="shrink-0 whitespace-nowrap">{i === 0 ? formatDuration(l.minutes) : signed(l.minutes)}</dd>
          </div>
        ))}
        <div className="flex justify-between gap-3 border-t border-line pt-0.5 font-medium text-ink">
          <dt>Sayılan süre</dt>
          <dd className="shrink-0 whitespace-nowrap">{formatDuration(total)}</dd>
        </div>
      </dl>
    </details>
  );
}
