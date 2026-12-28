import { ChevronLeft } from "lucide-react";
import { getMe, getMyPoolOffers, getShiftPool, getShiftPoolState, getMyShifts } from "@/lib/api-server";
import { addDaysIso, thisMondayIso, todayIso, nowWallClock } from "@/lib/date";
import { hasStarted } from "@/lib/shift-swap";
import { ButtonLink, PageHeader } from "@/components/ui";
import StaffPool, { type PoolSection } from "@/components/staff/StaffPool";

export const metadata = { title: "Vardiya havuzu | Shiftle" };

// Personel Vardiya Havuzu. "Bırak" kendi vardiyalarımdan (getMyShifts, self-read ucu) seçilir,
// "Al" havuz listesidir (getShiftPool). ?vardiya=<id> seçili açar, ?bolum=al|birak bölümü seçer.
export default async function StaffPoolPage({ searchParams }: { searchParams: Promise<{ vardiya?: string; bolum?: string }> }) {
  const { vardiya, bolum } = await searchParams;
  const monday = thisMondayIso();

  const [me, offers, pool, myShifts, state] = await Promise.all([
    getMe(),
    getMyPoolOffers(),
    getShiftPool(),
    getMyShifts(`${monday}T00:00:00.000Z`, `${addDaysIso(monday, 28)}T00:00:00.000Z`),
    getShiftPoolState(),
  ]);

  const now = nowWallClock();
  const offeredIds = new Set(offers.map((o) => o.shiftId));
  // Başlamış/geçmiş vardiya "Al"ınamaz, listede gösterilmez. Kendi sunduğum ayrı bölümde.
  const upcomingPool = pool.filter((p) => !hasStarted(p, now) && !offeredIds.has(p.id));
  const section: PoolSection =
    vardiya || bolum === "birak" ? "birak" : bolum === "al" || upcomingPool.length > 0 ? "al" : "birak";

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
      <PageHeader title="Vardiya havuzu" description="Açık vardiyaları al ya da vardiyanı havuza bırak." />
      <StaffPool
        key={`${section}-${vardiya ?? ""}`}
        offers={offers.filter((o) => !hasStarted(o, now))}
        myShifts={myShifts}
        pool={upcomingPool}
        state={state}
        branches={me.branches}
        initialSection={section}
        initialShiftId={vardiya ?? null}
        today={todayIso()}
        now={now}
        monday={monday}
      />
    </div>
  );
}
