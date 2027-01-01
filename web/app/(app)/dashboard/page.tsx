import { Building2 } from "lucide-react";
import { EmptyState } from "@/components/ui";
import { getBranches, getMe, getShifts, getTimeOffRequests, getOpenNotes, getShiftNotes, getStaff, getPositions, getPendingAvailabilities, getPendingShiftSwaps, getPendingShiftTrades, getOpenCovers, getChecklistRuns, getPublishReminder, getPulseWeek, getSetupGuide, getDaySummary, getTasks, getApprovedTimeOff, getClockRequests, getDocumentBoard, getDayCloseHistory, getTimeClocks, getClockRule, getClockScreens, getStockAttention } from "@/lib/api-server";
import { selectBranch } from "@/lib/branch";
import { stillInside } from "@/lib/timeclock-view";
import { lateLeaveMinutes } from "@/lib/clock-source";
import { currentBreak, pendingItems, screensSilent } from "@/lib/clock-state";
import { addDaysIso, mondayOf, nowWallClock, rangeForWeek, todayIso } from "@/lib/date";
import { Permission } from "@/lib/permissions";
import { can, isOwner } from "@/lib/roles";
import { firstUnpublishedWeek, weeksToRemind } from "@/lib/publish-reminder";
import { dayWork, tomorrowText } from "@/lib/day-work";
import { businessDay } from "@/lib/day-close";
import { DocumentState } from "@/lib/types";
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
  // Her kart, işi rolünde açık olana gelir (kıdemli onay kuyruklarını, eğitmen çizelgeyi görmez).
  const planner = can(me, Permission.Schedule);
  const leave = can(me, Permission.TimeOff);
  const requests = can(me, Permission.ShiftRequests);

  const today = todayIso(); // İşletmenin bugünü (İstanbul) — gece yarısı kaymasın
  // Vardiya saatleri duvar saati (UTC bileşeni = gösterilen saat): gün aralığı da öyle.
  const startOfDay = `${today}T00:00:00.000Z`;
  const endOfTomorrow = `${addDaysIso(today, 2)}T00:00:00.000Z`;

  // Haftanın tamamı: "dikkat isteyenler" kartı taslak ve açık vardiyaları sayar.
  const monday = mondayOf(new Date(`${today}T00:00:00.000Z`));
  const week = rangeForWeek(monday);

  // Ayarlardaki hatırlatma süresine giren ve henüz yayınlanmamış ilk hafta.
  const upcoming = () => (async () => {
    const { days } = await getPublishReminder();
    const weeks = weeksToRemind(today, days);
    if (weeks.length === 0) return null;
    const planned = await getShifts(branch.id, rangeForWeek(weeks[0]).startIso, rangeForWeek(weeks[weeks.length - 1]).endIso);
    return firstUnpublishedWeek(weeks, planned);
  })().catch(() => null);

  // Paralel Veri Çekimi
  const [weekShifts, shifts, timeOffs, notes, staff, positions, poolRequests, tradeRequests, availabilityRequests, unpublishedWeek, covers, checklistRuns, openNotes, pulse, guide, summary, tasks, approved, documents, clockRequests, closes, todayClocks, clockRule, stock] = await Promise.all([
    getShifts(branch.id, week.startIso, week.endIso),
    getShifts(branch.id, startOfDay, endOfTomorrow),
    leave ? getTimeOffRequests() : [],
    getShiftNotes(branch.id, addDaysIso(today, -6), today),
    getStaff(),
    getPositions(),
    requests ? getPendingShiftSwaps().catch(() => []) : [],
    requests ? getPendingShiftTrades().catch(() => []) : [],
    leave ? getPendingAvailabilities().catch(() => []) : [],
    planner ? upcoming() : null,
    planner ? getOpenCovers(branch.id).catch(() => []) : [],
    getChecklistRuns(branch.id, today).catch(() => []),
    getOpenNotes(branch.id).catch(() => []),
    can(me, Permission.Pulse) ? getPulseWeek(branch.id, monday).catch(() => null) : null,
    isOwner(me.roles) ? getSetupGuide().catch(() => null) : null,
    getDaySummary(branch.id, today).catch(() => null),
    can(me, Permission.Tasks) ? getTasks(branch.id).catch(() => []) : [],
    leave ? getApprovedTimeOff(today, addDaysIso(today, 6)).catch(() => []) : [],
    can(me, Permission.Documents) ? getDocumentBoard(branch.id).catch(() => null) : null,
    can(me, Permission.ClockFix) ? getClockRequests(branch.id).catch(() => []) : [],
    // Kapanış bilgisi sahip ve yöneticiye; bildirim gitmez, buradan okur.
    can(me, Permission.DayClose) && (isOwner(me.roles) || me.roles.includes("Manager")) ? getDayCloseHistory(branch.id).catch(() => []) : [],
    can(me, Permission.TimeClock) ? getTimeClocks(branch.id, today, today, true).catch(() => null) : null,
    can(me, Permission.TimeClock) ? getClockRule().catch(() => null) : null,
    can(me, Permission.Stock) ? getStockAttention(branch.id).catch(() => null) : null,
  ]);

  // Sadece bekleyen (status === 0) izinleri filtrele
  const pendingTimeOffs = timeOffs.filter(t => t.status === 0);

  // İzin kişiye bağlıdır; bu şubede çalışmayanların izni burada bilgi değildir.
  const here = new Set(staff.filter((s) => s.branchIds.includes(branch.id)).map((s) => s.id));
  const tomorrowIso = addDaysIso(today, 1);
  const now = nowWallClock();
  const pending = pendingItems(clockRequests).filter((i) => staff.some((s) => s.id === i.clock.userId && s.canDecide));

  const yesterday = addDaysIso(businessDay(now), -1);
  const close = closes.find((c) => c.date === yesterday);

  // Yalnız QR'da ekran kapalıysa ekip kod okutamaz.
  const screens = clockRule?.requireQr && can(me, Permission.ClockFix) ? await getClockScreens(branch.id).catch(() => []) : [];

  return (
    <DashboardBoard 
      branch={branch}
      screenDown={screensSilent(screens, shifts, now)}
      todayShifts={shifts.filter((s) => s.startTime.slice(0, 10) <= today)}
      weekShifts={weekShifts}
      unpublishedWeek={unpublishedWeek}
      covers={covers}
      noShows={summary?.notClockedIn ?? []}
      noClockOut={summary?.notClockedOut ?? []}
      breakAsks={pending.filter((i) => i.kind === "ask").map((i) => i.clock.userFullName ?? "")}
      resting={todayClocks && clockRule && {
        people: todayClocks.filter((c) => !c.rejected && !c.checkOutTime && currentBreak(c)?.startTime),
        inside: stillInside(todayClocks, now).map((c) => c.userId), // günler öncesinden açık kalan kayıt "içeride" sayılmaz
        serverNow: clockRule.serverNow,
      }}
      clockRequests={pending.flatMap((i) => i.kind === "ask" ? [] : [{
        name: i.clock.userFullName ?? "",
        late: i.kind === "back" || i.clock.checkInPending || i.clock.checkOutPending ? null : lateLeaveMinutes(i.clock),
        back: i.kind === "back",
      }])}
      documents={documents?.people.flatMap((p) => p.documents
        .filter((d) => d.state === DocumentState.Expired || d.state === DocumentState.Expiring)
        .map((d) => `${p.name}: ${d.name}`)) ?? []}
      work={dayWork(checklistRuns, tasks, today, now)}
      tomorrow={{ text: tomorrowText(shifts, today), href: `/schedule?week=${mondayOf(new Date(`${tomorrowIso}T00:00:00Z`))}` }}
      access={{ roles: me.roles, permissions: me.permissions }}
      outReadings={checklistRuns.reduce((n, r) => n + r.outCount, 0)}
      pendingTimeOffs={pendingTimeOffs}
      approvedTimeOffs={approved.filter((t) => here.has(t.userId))}
      recentNotes={notes}
      openNotes={openNotes}
      stock={stock}
      struggling={pulse?.watch.map((w) => w.name) ?? []}
      staffList={staff}
      positions={positions}
      pendingAvailabilities={availabilityRequests.length}
      poolRequests={poolRequests}
      tradeRequests={tradeRequests}
      guide={guide?.show ? guide : null}
      lastClose={close?.closed && close.at ? { date: yesterday, at: close.at, openCount: close.openCount ?? 0 } : null}
      now={now}
      userName={me.name ?? ""}
      todayStr={today}
    />
  );
}
