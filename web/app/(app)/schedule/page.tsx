import { Building2 } from "lucide-react";
import { EmptyState } from "@/components/ui";
import { redirect } from "next/navigation";
import { getBranches, getShifts, getStaff, getPositions, getAvailabilities, ApiError } from "@/lib/api-server";
import { selectBranch } from "@/lib/branch";
import { mondayOf, addDaysIso, rangeForWeek, todayIso } from "@/lib/date";
import ScheduleBoard from "@/components/schedule/ScheduleBoard";

export const metadata = { title: "Çizelge | Shiftle" };

type SearchParams = { week?: string };

// Vardiya çizelgesi. Şube global switcher'dan (cookie); hafta link-tabanlı (?week=).
export default async function SchedulePage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const sp = await searchParams;

  let branches;
  try {
    branches = await getBranches();
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) redirect("/login");
    throw e;
  }

  const branch = await selectBranch(branches);
  if (!branch) {
    return (
      <EmptyState
        bordered
        icon={<Building2 />}
        title="Önce bir şube ekle"
        description="Bu ekranı kullanmak için en az bir şubeye ihtiyacın var."
      />
    );
  }
  const branchId = branch.id;
  // Bu haftanın pazartesisi işletmenin bugününden (İstanbul) — gece 00–03 arası önceki haftaya kaymasın.
  const today = todayIso();
  const thisMonday = mondayOf(new Date(`${today}T00:00:00.000Z`));
  const weekStart = sp.week ?? thisMonday;

  const { startIso, endIso } = rangeForWeek(weekStart);
  let shifts;
  let staff;
  let positions;
  try {
    [shifts, staff, positions] = await Promise.all([
      getShifts(branchId, startIso, endIso),
      getStaff(),
      getPositions(),
    ]);
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) redirect("/login");
    throw e;
  }

  // Müsaitlik ucu kişi başına çalışır (userId zorunlu); uyarıda notu gösterebilmek için hepsi çekilir.
  const availabilities = (await Promise.all(staff.map((s) => getAvailabilities(s.id)))).flat();

  // Hafta boşsa "geçen haftayı kopyala" için önceki haftayı da çek.
  let previousShifts: typeof shifts = [];
  if (shifts.length === 0) {
    const prev = rangeForWeek(addDaysIso(weekStart, -7));
    previousShifts = await getShifts(branchId, prev.startIso, prev.endIso);
  }

  const hrefFor = (week: string) => `/schedule?week=${week}`;
  const prevWeek = addDaysIso(weekStart, -7);
  const nextWeek = addDaysIso(weekStart, 7);

  return (
    // key: şube/hafta değişince board state'i (optimistic) sıfırlanır
    <ScheduleBoard
      key={`${branchId}-${weekStart}`}
      initialShifts={shifts}
      weekStartIso={weekStart}
      branchId={branchId}
      branchName={branch.name}
      todayStr={today}
      hrefs={{ prev: hrefFor(prevWeek), next: hrefFor(nextWeek), current: hrefFor(thisMonday) }}
      staff={staff}
      positions={positions}
      previousShifts={previousShifts}
      availabilities={availabilities}
    />
  );
}
