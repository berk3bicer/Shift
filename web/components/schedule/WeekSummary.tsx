import Link from "next/link";
import { Avatar, Badge, Card, CardHeader } from "@/components/ui";
import type { PositionDto, ScheduleIssueDto, ShiftDto, StaffDto } from "@/lib/types";
import { estimateLaborCost, paidHours, type OvertimeRules } from "@/lib/labor-cost";
import { LABOR_RULE_LABEL } from "@/lib/labor-rules";
import { formatHours, formatMoney } from "@/lib/format";
import { cn } from "@/lib/cn";

// Haftalık saat özeti: kişi başı planlanan toplam. Rozetler sunucunun kanun denetiminden gelir.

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
  let openCount = 0;
  for (const s of shifts) {
    if (!s.userId) {
      openCount++;
      continue;
    }
    const p = people.get(s.userId) ?? { name: s.userFullName ?? "İsimsiz", total: 0 };
    p.total += hoursOf(s);
    people.set(s.userId, p);
  }
  const rows = [...people.entries()].sort((a, b) => b[1].total - a[1].total);
  const total = shifts.reduce((sum, s) => sum + hoursOf(s), 0);

  return (
    <Card className="overflow-hidden">
      <CardHeader
        title="Haftalık saatler"
        description={`Toplam ${formatHours(total)}${overtime.breakAfterHours > 0 ? " (otomatik mola düşüldü)" : ""}${openCount ? ` · ${openCount} açık vardiya` : ""}`}
        divider
      />
      {showCost && (
      <div className="border-b border-line px-5 py-4">
        <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
          <div>
            <p className="text-xs text-muted">Tahmini işçilik maliyeti</p>
            <p className="text-2xl font-semibold tabular-nums text-ink">
              {cost.hoursPaid > 0 ? formatMoney(cost.total) : "—"}
            </p>
          </div>
          {cost.overtimeHours > 0 && (
            <p className="text-xs text-muted">
              İçinde {formatHours(cost.overtimeHours)} fazla mesai primi var
            </p>
          )}
        </div>
        {cost.byPosition.length > 0 && (
          <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted">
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
        <p className="mt-2 text-xs text-faint">
          Planlanan saatlere göre tahmin. Gece, hafta sonu ve tatil primi bordro kapanışında eklenir.
        </p>
      </div>
      )}
      <ul className="grid gap-x-8 px-5 py-2 sm:grid-cols-2 xl:grid-cols-3">
        {rows.map(([id, p]) => {
          const limit = overtime.thresholdHours;
          const rules = [...new Set(issues.filter((i) => i.userId === id).map((i) => i.rule))];
          const over = p.total > limit;
          return (
            <li key={id} className="flex items-center gap-3 py-2.5">
              <Avatar name={p.name} size="sm" />
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="truncate text-[13px] font-medium text-ink">{p.name}</span>
                  <span className="shrink-0 text-xs tabular-nums text-muted">
                    {formatHours(p.total)} / {limit}
                  </span>
                </div>
                <div aria-hidden="true" className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-subtle">
                  <div
                    className={cn("h-full rounded-full", over ? "bg-danger" : p.total > limit - 5 ? "bg-warning" : "bg-primary")}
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
    </Card>
  );
}
