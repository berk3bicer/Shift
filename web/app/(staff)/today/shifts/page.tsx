import { CalendarDays } from "lucide-react";
import { getMyShifts, getMyTimeOffRequests } from "@/lib/api-server";
import { addDaysIso, nowWallClock, thisMondayIso, todayIso } from "@/lib/date";
import { weekAxis } from "@/lib/day-board";
import { myWeeks } from "@/lib/my-weeks";
import { EmptyState } from "@/components/ui";
import MyWeekCard from "@/components/staff/MyWeekCard";
import ShiftsHeader from "@/components/staff/ShiftsHeader";

export const metadata = { title: "Vardiyalar | Shiftle" };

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
  const axis = weekAxis(shifts); // bütün haftalar aynı ölçekte

  return (
    <div>
      <ShiftsHeader view="/today/shifts" />

      {shifts.length === 0 ? (
        <EmptyState
          bordered
          icon={<CalendarDays />}
          title="Vardiyan yok"
          description="Önümüzdeki 4 hafta için yayınlanmış vardiyan yok."
        />
      ) : (
        <div className="space-y-4 panel:xl:grid panel:xl:grid-cols-2 panel:xl:items-start panel:xl:space-y-0 panel:xl:gap-4">
          {myWeeks(shifts, timeOff, monday).map((week) => (
            <MyWeekCard
              key={week.start}
              week={week}
              axis={axis}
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
