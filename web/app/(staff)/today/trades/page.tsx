import { ChevronLeft } from "lucide-react";
import { getMe, getMyShiftTrades, getMyShifts, getTradeColleagues } from "@/lib/api-server";
import { addDaysIso, nowWallClock, thisMondayIso, todayIso } from "@/lib/date";
import { ButtonLink, PageHeader } from "@/components/ui";
import StaffTrades from "@/components/staff/StaffTrades";

export const metadata = { title: "Vardiya takası | Shiftle" };

// Personel vardiya takası: öner (tek vardiya / tüm hafta), gelen teklifleri yanıtla, taleplerimi izle.
// ?vardiya=<id> ile gelinirse o vardiya seçili açılır.
export default async function StaffTradesPage({ searchParams }: { searchParams: Promise<{ vardiya?: string }> }) {
  const { vardiya } = await searchParams;
  const monday = thisMondayIso();

  const [me, trades, colleagues, myShifts] = await Promise.all([
    getMe(),
    getMyShiftTrades(),
    getTradeColleagues(),
    getMyShifts(`${monday}T00:00:00.000Z`, `${addDaysIso(monday, 28)}T00:00:00.000Z`),
  ]);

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
      <StaffTrades
        key={vardiya ?? ""}
        myUserId={me.userId}
        trades={trades}
        colleagues={colleagues}
        myShifts={myShifts}
        branches={me.branches}
        initialShiftId={vardiya ?? null}
        today={todayIso()}
        now={nowWallClock()}
        monday={monday}
      />
    </div>
  );
}
