import { Building2 } from "lucide-react";
import { EmptyState } from "@/components/ui";
import { getBranches, getMe, getShifts, getTimeOffRequests, getShiftNotes, getStaff, getPositions } from "@/lib/api-server";
import { selectBranch } from "@/lib/branch";
import { addDaysIso, mondayOf, rangeForWeek, todayIso } from "@/lib/date";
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

  const today = todayIso(); // İşletmenin bugünü (İstanbul) — gece yarısı kaymasın
  // Vardiya saatleri duvar saati (UTC bileşeni = gösterilen saat): gün aralığı da öyle.
  const startOfDay = `${today}T00:00:00.000Z`;
  const endOfDay = `${addDaysIso(today, 1)}T00:00:00.000Z`;

  // Haftanın tamamı: "dikkat isteyenler" kartı taslak ve açık vardiyaları sayar.
  const monday = mondayOf(new Date(`${today}T00:00:00.000Z`));
  const week = rangeForWeek(monday);

  // Paralel Veri Çekimi
  const [weekShifts, shifts, timeOffs, notes, staff, positions] = await Promise.all([
    getShifts(branch.id, week.startIso, week.endIso),
    getShifts(branch.id, startOfDay, endOfDay),
    getTimeOffRequests(),
    getShiftNotes(branch.id, today),
    getStaff(),
    getPositions()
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
      userName={me.name ?? ""}
      todayStr={today}
    />
  );
}
