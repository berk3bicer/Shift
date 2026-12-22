import { Building2 } from "lucide-react";
import { EmptyState } from "@/components/ui";
import { getBranches, getMe, getShifts, getTimeOffRequests, getOpenNotes, getShiftNotes, getStaff, getPositions, getPendingAvailabilities, getPendingShiftSwaps, getPendingShiftTrades, getOpenCovers, getChecklistRuns, getPublishReminder, getPulseWeek, getSetupGuide } from "@/lib/api-server";
import { selectBranch } from "@/lib/branch";
import { addDaysIso, mondayOf, nowWallClock, rangeForWeek, todayIso } from "@/lib/date";
import { isLate } from "@/lib/checklist";
import { isManager, isOwner } from "@/lib/roles";
import { firstUnpublishedWeek, weeksToRemind } from "@/lib/publish-reminder";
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

  // Ayarlardaki hatırlatma süresine giren ve henüz yayınlanmamış ilk hafta.
  const upcoming = (async () => {
    const { days } = await getPublishReminder();
    const weeks = weeksToRemind(today, days);
    if (weeks.length === 0) return null;
    const planned = await getShifts(branch.id, rangeForWeek(weeks[0]).startIso, rangeForWeek(weeks[weeks.length - 1]).endIso);
    return firstUnpublishedWeek(weeks, planned);
  })().catch(() => null);

  // Paralel Veri Çekimi
  const [weekShifts, shifts, timeOffs, notes, staff, positions, poolRequests, tradeRequests, availabilityRequests, unpublishedWeek, covers, checklistRuns, openNotes, pulse, guide] = await Promise.all([
    getShifts(branch.id, week.startIso, week.endIso),
    getShifts(branch.id, startOfDay, endOfDay),
    canApprove ? getTimeOffRequests() : [],
    getShiftNotes(branch.id, addDaysIso(today, -1), today),
    getStaff(),
    getPositions(),
    canApprove ? getPendingShiftSwaps().catch(() => []) : [],
    canApprove ? getPendingShiftTrades().catch(() => []) : [],
    canApprove ? getPendingAvailabilities().catch(() => []) : [],
    upcoming,
    getOpenCovers(branch.id).catch(() => []),
    getChecklistRuns(branch.id, today).catch(() => []),
    getOpenNotes(branch.id).catch(() => []),
    canApprove ? getPulseWeek(branch.id, monday).catch(() => null) : null,
    isOwner(me.roles) ? getSetupGuide().catch(() => null) : null,
  ]);

  // Sadece bekleyen (status === 0) izinleri filtrele
  const pendingTimeOffs = timeOffs.filter(t => t.status === 0);

  return (
    <DashboardBoard 
      branch={branch}
      todayShifts={shifts}
      weekShifts={weekShifts}
      unpublishedWeek={unpublishedWeek}
      covers={covers}
      outReadings={checklistRuns.reduce((n, r) => n + r.outCount, 0)}
      lateChecklists={checklistRuns.filter((r) => isLate(r, nowWallClock())).map((r) => r.checklistName)}
      pendingTimeOffs={pendingTimeOffs}
      recentNotes={notes}
      openNotes={openNotes}
      struggling={pulse?.watch.map((w) => w.name) ?? []}
      staffList={staff}
      positions={positions}
      pendingAvailabilities={availabilityRequests.length}
      poolRequests={poolRequests}
      tradeRequests={tradeRequests}
      guide={guide?.show ? guide : null}
      canApprove={canApprove}
      userName={me.name ?? ""}
      todayStr={today}
    />
  );
}
