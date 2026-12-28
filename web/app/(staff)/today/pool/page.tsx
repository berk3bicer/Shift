import { ChevronLeft } from "lucide-react";
import { getMyPoolOffers, getShiftPool, getMyShifts } from "@/lib/api-server";
import { addDaysIso, thisMondayIso, nowWallClock } from "@/lib/date";
import { ButtonLink, PageHeader } from "@/components/ui";
import StaffPool from "@/components/staff/StaffPool";

export const metadata = { title: "Vardiya havuzu | Shiftle" };

// Personel Vardiya Havuzu. "Bırak" için kendi YAYINDAKİ (status=1) vardiyalarım gerekir →
// getMyShifts (self-read ucu). "Al" için havuz listesi → getShiftPool.
export default async function StaffPoolPage() {
  const weekStart = thisMondayIso();
  const rangeStart = `${weekStart}T00:00:00.000Z`;
  const rangeEnd = `${addDaysIso(weekStart, 28)}T00:00:00.000Z`;

  const [offers, pool, myShifts] = await Promise.all([
    getMyPoolOffers(),
    getShiftPool(),
    getMyShifts(rangeStart, rangeEnd),
  ]);

  // Yalnızca Yayında (1) vardiyalar havuza bırakılabilir (Taslak bırakılamaz, zaten Havuzda/Dolduruldu değil).
  // Yalnız henüz başlamamış yayındaki vardiyalar bırakılabilir (geçmiş günler listelenmesin).
  const now = nowWallClock();
  const upcoming = (s: { startTime: string }) => s.startTime.slice(0, 16) > now;
  const offeredIds = new Set(offers.map((o) => o.shiftId));
  const offerable = myShifts.filter((s) => s.status === 1 && upcoming(s) && !offeredIds.has(s.id));
  // Başlamış/geçmiş açık vardiya "Al"ınamaz → listede gösterme. Kendi sunduğum ayrı bölümde.
  const upcomingPool = pool.filter((p) => upcoming(p) && !offeredIds.has(p.id));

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
      <PageHeader title="Vardiya havuzu" description="Bırakmak istediğin vardiyayı sun, açık vardiyaları al." />
      <StaffPool offers={offers.filter(upcoming)} offerable={offerable} pool={upcomingPool} />
    </div>
  );
}
