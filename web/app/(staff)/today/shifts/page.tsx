import { CalendarDays } from "lucide-react";
import { getMyShifts, getMyTimeOffRequests } from "@/lib/api-server";
import { addDaysIso, nowWallClock, thisMondayIso, todayIso } from "@/lib/date";
import { myWeeks } from "@/lib/my-weeks";
import { ButtonLink, EmptyState } from "@/components/ui";
import MyWeekCard from "@/components/staff/MyWeekCard";

export const metadata = { title: "Vardiyalarım | Shiftle" };

const WEEK_TITLES = ["Bu hafta", "Gelecek hafta"];

// Personel "Vardiyalarım" — salt-okuma. GET /api/shifts/mine (yalnızca kendi vardiyaları,
// UserId JWT'den). Pencere: bu haftanın Pazartesi'sinden +4 hafta.
export default async function StaffShiftsPage() {
  const monday = thisMondayIso();
  const [shifts, timeOff] = await Promise.all([
    getMyShifts(`${monday}T00:00:00.000Z`, `${addDaysIso(monday, 28)}T00:00:00.000Z`),
    getMyTimeOffRequests().catch(() => []),
  ]);
  const today = todayIso();
  const now = nowWallClock();

  return (
    <div>
      <header className="mb-5 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <h1 className="text-title text-ink">Vardiyalarım</h1>
        <div className="flex gap-2">
          <ButtonLink href="/today/trades" variant="secondary" size="sm">
            Takas
          </ButtonLink>
          <ButtonLink href="/today/pool" variant="secondary" size="sm" aria-label="Vardiya havuzu">
            Havuz
          </ButtonLink>
        </div>
      </header>

      {shifts.length === 0 ? (
        <EmptyState
          bordered
          icon={<CalendarDays />}
          title="Vardiyan yok"
          description="Önümüzdeki 4 hafta için yayınlanmış vardiyan yok."
        />
      ) : (
        <div className="space-y-4">
          {myWeeks(shifts, timeOff, monday).map((week) => (
            <MyWeekCard
              key={week.start}
              week={week}
              title={WEEK_TITLES.find((_, i) => addDaysIso(monday, i * 7) === week.start) ?? null}
              today={today}
              now={now}
            />
          ))}
        </div>
      )}
    </div>
  );
}
