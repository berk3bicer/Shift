import Link from "next/link";
import { Avatar, Badge } from "@/components/ui";
import FoldCard from "./FoldCard";
import type { PositionDto, ScheduleIssueDto, ShiftDto, StaffDto } from "@/lib/types";
import { estimateLaborCost, paidHours, type OvertimeRules } from "@/lib/labor-cost";
import { LABOR_RULE_LABEL } from "@/lib/labor-rules";
import { formatHours, formatMoney } from "@/lib/format";
import { cn } from "@/lib/cn";

// Haftalık saat ve maliyet: kapalıyken toplam, açılınca görev görev. Kişi başı saat bilgisayarda
// çizelgenin satırlarında yazar, burada yalnız telefonda listelenir. Rozetler kanun denetiminden gelir.

const NO_BREAK_NOTE = " Saatler molalar düşülmeden sayılır; otomatik molayı Ayarlar'dan açabilirsin.";

export default function WeekSummary({
  shifts,
  positions,
  overtime,
  staff,
  showCost,
  issues,
}: {
  shifts: ShiftDto[];
  positions: PositionDto[];
  overtime: OvertimeRules;
  staff: StaffDto[];
  showCost: boolean;
  issues: ScheduleIssueDto[];
}) {
  const cost = estimateLaborCost(shifts, positions, overtime, staff);
  const paid = paidHours(shifts, overtime);
  const hoursOf = (s: ShiftDto) => paid.get(s.id) ?? 0;
  const strict = issues.some((i) => i.needsReason);
  const people = new Map<string, { name: string; total: number }>();
  for (const s of shifts) {
    if (!s.userId) continue;
    const p = people.get(s.userId) ?? { name: s.userFullName ?? "İsimsiz", total: 0 };
    p.total += hoursOf(s);
    people.set(s.userId, p);
  }
  const rows = [...people.entries()].sort((a, b) => b[1].total - a[1].total);
  const total = shifts.reduce((sum, s) => sum + hoursOf(s), 0);

  return (
    <FoldCard
      title={showCost ? "Haftalık maliyet" : "Haftalık saatler"}
      summary={[
        showCost && cost.hoursPaid > 0 && `Yaklaşık ${formatMoney(cost.total)}`,
        formatHours(total),
        showCost && cost.hoursUnrated > 0 && "ücreti eksik pozisyon var",
      ].filter(Boolean).join(", ")}
      className={showCost ? undefined : "md:hidden"}
    >
      {showCost && (
      <div className="px-4 py-3.5 max-md:border-b max-md:border-line">
        {cost.byPosition.length > 0 && (
          <ul className="flex flex-wrap gap-x-5 gap-y-1 text-[13px] text-muted">
            {cost.byPosition.map((p) => (
              <li key={p.positionId}>
                {p.name}{" "}
                <span className="tabular-nums text-ink-soft">
                  {p.rate == null ? "ücret yok" : formatMoney(p.cost)}
                </span>{" "}
                <span className="tabular-nums">({formatHours(p.hours)})</span>
              </li>
            ))}
          </ul>
        )}
        {cost.hoursUnrated > 0 && (
          <p className="mt-3 text-xs text-warning-ink">
            {formatHours(cost.hoursUnrated)} için saat ücreti tanımlı değil, maliyete katılmadı.{" "}
            <Link href="/ekip" className="underline underline-offset-2">Ekip sayfasından ücret gir</Link>
          </p>
        )}
        <p className="mt-2 text-xs text-muted">
          Planlanan saatlere göre tahmin{cost.overtimeHours > 0 && `, içinde ${formatHours(cost.overtimeHours)} fazla mesai primi var`}. Gece, hafta sonu ve tatil primi bordro kapanışında eklenir.
          {overtime.breakAfterHours <= 0 && NO_BREAK_NOTE}
        </p>
      </div>
      )}
      {!showCost && overtime.breakAfterHours <= 0 && <p className="px-4 pt-3 text-xs text-muted">{NO_BREAK_NOTE.trim()}</p>}
      <ul className="grid gap-x-8 px-4 py-2 sm:grid-cols-2 md:hidden">
        {rows.map(([id, p]) => {
          const limit = overtime.thresholdHours;
          const rules = [...new Set(issues.filter((i) => i.userId === id).map((i) => i.rule))];
          const over = p.total > limit;
          return (
            <li key={id} className="flex items-start gap-3 py-2.5">
              <Avatar name={p.name} size="sm" />
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="truncate text-[13px] font-medium text-ink">{p.name}</span>
                  <span className="shrink-0 text-xs tabular-nums text-muted">
                    {formatHours(p.total)} / {limit}
                  </span>
                </div>
                <div aria-hidden="true" className="mt-1.5 h-1 overflow-hidden rounded-full bg-ink/[0.07]">
                  <div
                    className={cn("h-full rounded-full", over ? "bg-danger" : p.total > limit - 5 ? "bg-warning" : "bg-coffee")}
                    style={{ width: `${Math.min(100, (p.total / limit) * 100)}%` }}
                  />
                </div>
                {rules.length > 0 && (
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {rules.map((r) => (
                      <Badge key={r} tone={strict && r !== 6 ? "warning" : "neutral"}>{LABOR_RULE_LABEL[r]}</Badge>
                    ))}
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </FoldCard>
  );
}
