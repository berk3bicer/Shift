import { ChevronLeft } from "lucide-react";
import { getMe, getMyShiftTrades, getMyShifts, getTradeColleagues } from "@/lib/api-server";
import { addDaysIso, nowWallClock, thisMondayIso } from "@/lib/date";
import { ButtonLink, PageHeader } from "@/components/ui";
import StaffTrades from "@/components/staff/StaffTrades";
import { ShiftStatus } from "@/lib/types";

export const metadata = { title: "Vardiya takası | Shiftle" };

// Personel vardiya takası: öner (tek vardiya / tüm hafta), gelen teklifleri yanıtla, taleplerimi izle.
export default async function StaffTradesPage() {
  const weekStart = thisMondayIso();
  const rangeStart = `${weekStart}T00:00:00.000Z`;
  const rangeEnd = `${addDaysIso(weekStart, 28)}T00:00:00.000Z`;

  const [me, trades, colleagues, myShifts] = await Promise.all([
    getMe(),
    getMyShiftTrades(),
    getTradeColleagues(),
    getMyShifts(rangeStart, rangeEnd),
  ]);

  const now = nowWallClock();
  const tradable = myShifts
    .filter((s) => (s.status === ShiftStatus.Published || s.status === ShiftStatus.Filled) && s.startTime.slice(0, 16) > now)
    .sort((a, b) => a.startTime.localeCompare(b.startTime));

  return (
    <div>
      <ButtonLink
        href="/today/shifts"
        variant="ghost"
        size="sm"
        leftIcon={<ChevronLeft />}
        className="-ml-2 mb-2 panel:hidden!"
      >
        Vardiyalar
      </ButtonLink>
      <PageHeader
        keepDescription
        title="Vardiya takası"
        description="Vardiyanı ya da tüm haftanı bir arkadaşınla değiş. Karşı taraf kabul edince yönetici onaylar."
      />
      <StaffTrades myUserId={me.userId} trades={trades} colleagues={colleagues} myShifts={tradable} />
    </div>
  );
}
