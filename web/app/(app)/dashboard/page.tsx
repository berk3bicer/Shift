import { Building2 } from "lucide-react";
import { EmptyState } from "@/components/ui";
import { getBranches, getMe, getShifts, getTimeOffRequests, getShiftNotes, getStaff, getPositions, getPendingAvailabilities, getPendingShiftSwaps, getPendingShiftTrades } from "@/lib/api-server";
import { selectBranch } from "@/lib/branch";
import { addDaysIso, mondayOf, rangeForWeek, todayIso } from "@/lib/date";
import { isManager } from "@/lib/roles";
import DashboardBoard from "@/components/dashboard/DashboardBoard";

export const metadata = {
  title: "Ana Sayfa | Shiftle",
};

export default async function DashboardPage() {
  const branches = await getBranches();
  if (branches.length === 0) {
    return (
      <EmptyState
        bordered
        icon={<Building2 />}
        title="Önce bir şube ekle"
        description="Bu ekranı kullanmak için en az bir şubeye ihtiyacın var."
      />
    );
  }
  
  const branch = (await selectBranch(branches))!;
  const me = await getMe();
  const canApprove = isManager(me.roles); // kıdemli onay kuyruklarını görmez

  const today = todayIso(); // İşletmenin bugünü (İstanbul) — gece yarısı kaymasın
  // Vardiya saatleri duvar saati (UTC bileşeni = gösterilen saat): gün aralığı da öyle.
  const startOfDay = `${today}T00:00:00.000Z`;
  const endOfDay = `${addDaysIso(today, 1)}T00:00:00.000Z`;

  // Haftanın tamamı: "dikkat isteyenler" kartı taslak ve açık vardiyaları sayar.
  const monday = mondayOf(new Date(`${today}T00:00:00.000Z`));
  const week = rangeForWeek(monday);

  // Paralel Veri Çekimi
  const [weekShifts, shifts, timeOffs, notes, staff, positions, poolRequests, tradeRequests, availabilityRequests] = await Promise.all([
    getShifts(branch.id, week.startIso, week.endIso),
    getShifts(branch.id, startOfDay, endOfDay),
    canApprove ? getTimeOffRequests() : [],
    getShiftNotes(branch.id, today),
    getStaff(),
    getPositions(),
    canApprove ? getPendingShiftSwaps().catch(() => []) : [],
    canApprove ? getPendingShiftTrades().catch(() => []) : [],
    canApprove ? getPendingAvailabilities().catch(() => []) : [],
  ]);

  // Sadece bekleyen (status === 0) izinleri filtrele
  const pendingTimeOffs = timeOffs.filter(t => t.status === 0);

  return (
    <DashboardBoard 
      branch={branch}
      todayShifts={shifts}
      weekShifts={weekShifts}
      pendingTimeOffs={pendingTimeOffs}
      recentNotes={notes}
      staffList={staff}
      positions={positions}
      pendingAvailabilities={availabilityRequests.length}
      poolRequests={poolRequests}
      tradeRequests={tradeRequests}
      canApprove={canApprove}
      userName={me.name ?? ""}
      todayStr={today}
    />
  );
}
