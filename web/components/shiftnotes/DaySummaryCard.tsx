import type { ReactNode } from "react";
import type { DaySummaryDto } from "@/lib/types";
import { formatHours } from "@/lib/format";
import { Card, CardHeader } from "@/components/ui";

// Gün özeti: kimse yazmaz, kayıtlardan çıkar. Yalnız söyleyecek bir şeyi olan satırlar görünür.
export default function DaySummaryCard({ summary: s, isToday }: { summary: DaySummaryDto; isToday: boolean }) {
  const rows: { label: string; value: ReactNode; hint?: string; attention?: boolean }[] = [];
  if (s.shiftCount > 0 || s.openShiftCount > 0)
    rows.push({ label: "Plan", value: `${s.shiftCount} vardiya, ${formatHours(s.plannedHours)}`, hint: s.openShiftCount > 0 ? `${s.openShiftCount} vardiya boş` : undefined });
  if (s.hasClock)
    rows.push({ label: "Çalışılan", value: formatHours(s.workedHours), hint: s.insideCount > 0 ? `${s.insideCount} kişi hâlâ işte` : undefined });
  if (s.hasClock)
    rows.push({ label: "Geç gelen", value: s.late.length === 0 ? "Yok" : s.late.map((l) => `${l.name} ${l.minutes} dk`).join(", ") });
  if (s.notClockedIn.length > 0) rows.push({ label: "Girişi yok", value: s.notClockedIn.join(", "), attention: true });
  if (s.notClockedOut.length > 0) rows.push({ label: "Çıkışı yok", value: s.notClockedOut.join(", "), attention: true });
  if (s.brokenClocks.length > 0) rows.push({ label: "Düzeltilecek", value: s.brokenClocks.join(", "), hint: "Giriş ile çıkış arası çok uzun, puantajda düzelt", attention: true });
  if (s.checklistTotal > 0)
    rows.push({
      label: "Listeler",
      value: `${s.checklistDone}/${s.checklistTotal} tamamlandı`,
      hint: s.unfinishedChecklists.length > 0 ? `Kalan: ${s.unfinishedChecklists.join(", ")}` : undefined,
      attention: !isToday && s.unfinishedChecklists.length > 0,
    });
  if (s.outReadings > 0)
    rows.push({ label: "Ölçüm", value: `${s.outReadings} sınır dışı`, hint: s.uncorrectedReadings > 0 ? `${s.uncorrectedReadings} tanesinde not yok` : "Hepsine not yazıldı", attention: s.uncorrectedReadings > 0 });
  if (s.tasksDone > 0) rows.push({ label: "Görev", value: `${s.tasksDone} görev bitti` });

  return (
    <Card className="overflow-hidden">
      <CardHeader divider title="Gün özeti" description={isToday ? "Şu ana kadar, kayıtlardan" : "Kayıtlardan çıkarıldı"} />
      {rows.length === 0 ? (
        <p className="px-5 py-4 text-sm text-muted">Bu güne ait vardiya, giriş ya da liste kaydı yok.</p>
      ) : (
        <dl className="divide-y divide-line">
          {rows.map((r) => (
            <div key={r.label} className="flex gap-3 px-5 py-2.5 text-sm">
              <dt className="w-24 shrink-0 text-muted">{r.label}</dt>
              <dd className={`min-w-0 flex-1 break-words tabular-nums ${r.attention ? "font-medium text-warning-ink" : "text-ink"}`}>
                {r.value}
                {r.hint && <span className="block text-xs font-normal text-muted">{r.hint}</span>}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </Card>
  );
}
