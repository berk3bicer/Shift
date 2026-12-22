import { CalendarDays } from "lucide-react";
import { getMyShifts } from "@/lib/api-server";
import { addDaysIso, formatDayLong, formatTime, todayIso, thisMondayIso } from "@/lib/date";
import { SHIFT_STATUS } from "@/lib/status";
import { Badge, ButtonLink, Card, EmptyState, PageHeader } from "@/components/ui";
import type { ShiftDto } from "@/lib/types";

export const metadata = { title: "Vardiyalarım | Shiftle" };

// Personel "Vardiyalarım" — salt-okuma. GET /api/shifts/mine (yalnızca kendi vardiyaları,
// UserId JWT'den). Pencere: bu haftanın Pazartesi'sinden +4 hafta.
export default async function StaffShiftsPage() {
  const weekStart = thisMondayIso();
  const rangeStart = `${weekStart}T00:00:00.000Z`;
  const rangeEnd = `${addDaysIso(weekStart, 28)}T00:00:00.000Z`;
  const shifts = await getMyShifts(rangeStart, rangeEnd);

  const today = todayIso();
  const sorted = [...shifts].sort((a, b) => a.startTime.localeCompare(b.startTime));
  const groups = new Map<string, ShiftDto[]>();
  for (const s of sorted) {
    const day = s.startTime.slice(0, 10);
    groups.set(day, [...(groups.get(day) ?? []), s]);
  }

  return (
    <div>
      <PageHeader
        title="Vardiyalarım"
        description="Önümüzdeki 4 haftanın programı."
        actions={
          <div className="flex gap-2">
            <ButtonLink href="/today/trades" variant="secondary" size="sm">
              Takas
            </ButtonLink>
            <ButtonLink href="/today/pool" variant="secondary" size="sm">
              Vardiya havuzu
            </ButtonLink>
          </div>
        }
      />

      {shifts.length === 0 ? (
        <EmptyState
          bordered
          icon={<CalendarDays />}
          title="Vardiyan yok"
          description="Önümüzdeki 4 hafta için planlanmış vardiyan yok."
        />
      ) : (
        <div className="space-y-5">
          {[...groups.entries()].map(([day, list]) => (
            <section key={day} className="space-y-2">
              <div className="flex items-center gap-2">
                <h2 className="text-heading text-ink">{formatDayLong(day)}</h2>
                {day === today && <Badge tone="accent">Bugün</Badge>}
              </div>
              <Card>
                <ul className="divide-y divide-line">
                  {list.map((s) => {
                    const code: number = s.status;
                    const st = SHIFT_STATUS[code] ?? null;
                    return (
                      <li key={s.id} className="flex items-center justify-between gap-3 px-5 py-3.5">
                        <div className="min-w-0">
                          <p className="font-semibold tabular-nums text-ink">
                            {formatTime(s.startTime)} – {formatTime(s.endTime)}
                          </p>
                          <p className="mt-0.5 flex items-center gap-2 text-[13px] text-muted">
                            <span
                              aria-hidden="true"
                              className="size-2 shrink-0 rounded-full bg-faint"
                              style={{ backgroundColor: s.positionColor ?? undefined }}
                            />
                            <span className="truncate">{s.positionName}</span>
                          </p>
                          {s.notes && <p className="mt-1 text-xs text-faint">{s.notes}</p>}
                        </div>
                        {st && <Badge tone={st.tone}>{st.label}</Badge>}
                      </li>
                    );
                  })}
                </ul>
              </Card>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
