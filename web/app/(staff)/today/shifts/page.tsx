import { CalendarDays } from "lucide-react";
import { getMe, getMyPoolOffers, getMyShifts, getMyTimeOffRequests, getShiftPoolState } from "@/lib/api-server";
import { addDaysIso, nowWallClock, thisMondayIso, todayIso } from "@/lib/date";
import { weekAxis } from "@/lib/day-board";
import { myWeeks } from "@/lib/my-weeks";
import { EmptyState } from "@/components/ui";
import MyShifts from "@/components/staff/MyShifts";
import ShiftsHeader from "@/components/staff/ShiftsHeader";

export const metadata = { title: "Vardiyalar | Shiftle" };

// Personel "Vardiyalarım". Vardiyaya dokununca havuz ve takas yolları açılır. GET /api/shifts/mine (yalnızca kendi vardiyaları,
// UserId JWT'den). Pencere: bu haftanın Pazartesi'sinden +4 hafta.
export default async function StaffShiftsPage() {
  const monday = thisMondayIso();
  const [shifts, timeOff, offers, poolState, me] = await Promise.all([
    getMyShifts(`${monday}T00:00:00.000Z`, `${addDaysIso(monday, 28)}T00:00:00.000Z`),
    getMyTimeOffRequests().catch(() => []),
    getMyPoolOffers().catch(() => []),
    getShiftPoolState(),
    getMe().catch(() => null),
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
        <MyShifts
          weeks={myWeeks(shifts, timeOff, monday)}
          axis={axis}
          today={today}
          now={now}
          monday={monday}
          offers={offers}
          poolClosed={poolState.closed}
          branches={me?.branches ?? []}
        />
      )}
    </div>
  );
}
