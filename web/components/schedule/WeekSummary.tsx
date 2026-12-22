import Link from "next/link";
import { Avatar, Badge, Card, CardHeader } from "@/components/ui";
import type { PositionDto, ShiftDto, StaffDto } from "@/lib/types";
import { estimateLaborCost } from "@/lib/labor-cost";
import { formatWeekdayShort, shiftDay } from "@/lib/date";
import { formatHours, formatMoney } from "@/lib/format";
import { cn } from "@/lib/cn";

// Haftalık saat özeti: kişi başı toplam; İş Kanunu sınırları (haftalık 45, günlük 11 saat)
// plan yayınlanmadan görünür. Sınırlar sunucudaki ShiftRuleChecker ile aynı.
const WEEK_LIMIT = 45;
const DAY_LIMIT = 11;
const hoursOf = (s: ShiftDto) => Math.max(0, (Date.parse(s.endTime) - Date.parse(s.startTime)) / 3_600_000);

export default function WeekSummary({
  shifts,
  positions,
  overtime,
  staff,
  showCost,
}: {
  shifts: ShiftDto[];
  positions: PositionDto[];
  overtime: { thresholdHours: number; multiplier: number };
  staff: StaffDto[];
  showCost: boolean;
}) {
  const cost = estimateLaborCost(shifts, positions, overtime, staff);
  const people = new Map<string, { name: string; total: number; days: Map<string, number> }>();
  let openCount = 0;
  for (const s of shifts) {
    if (!s.userId) {
      openCount++;
      continue;
    }
    const p = people.get(s.userId) ?? { name: s.userFullName ?? "İsimsiz", total: 0, days: new Map<string, number>() };
    const day = shiftDay(s.startTime);
    p.total += hoursOf(s);
    p.days.set(day, (p.days.get(day) ?? 0) + hoursOf(s));
    people.set(s.userId, p);
  }
  const rows = [...people.entries()].sort((a, b) => b[1].total - a[1].total);
  const total = shifts.reduce((sum, s) => sum + hoursOf(s), 0);

  return (
    <Card className="overflow-hidden">
      <CardHeader
        title="Haftalık saatler"
        description={`Toplam ${formatHours(total)}${openCount ? ` · ${openCount} açık vardiya` : ""}`}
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
          const longDays = [...p.days].filter(([, h]) => h > DAY_LIMIT);
          const over = p.total > WEEK_LIMIT;
          return (
            <li key={id} className="flex items-center gap-3 py-2.5">
              <Avatar name={p.name} size="sm" />
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="truncate text-[13px] font-medium text-ink">{p.name}</span>
                  <span className="shrink-0 text-xs tabular-nums text-muted">
                    {formatHours(p.total)} / {WEEK_LIMIT}
                  </span>
                </div>
                <div aria-hidden="true" className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-subtle">
                  <div
                    className={cn("h-full rounded-full", over ? "bg-danger" : p.total > WEEK_LIMIT - 5 ? "bg-warning" : "bg-primary")}
                    style={{ width: `${Math.min(100, (p.total / WEEK_LIMIT) * 100)}%` }}
                  />
                </div>
                {(over || longDays.length > 0) && (
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {over && <Badge tone="danger">Haftalık sınır aşıldı</Badge>}
                    {longDays.map(([day]) => (
                      <Badge key={day} tone="warning">{formatWeekdayShort(day)} 11 saati aşıyor</Badge>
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
