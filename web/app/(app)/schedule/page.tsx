import { Building2 } from "lucide-react";
import { EmptyState } from "@/components/ui";
import { redirect } from "next/navigation";
import { getBranches, getMe, getLaborCheckSettings, getScheduleDocuments, getSkillGaps, getOpenCovers, getScheduleIssues, getScheduleTemplates, getShifts, getStaff, getPositions, getAvailabilities, getTimeOffOf, getOvertimeSettings, getCommonTimes, ApiError } from "@/lib/api-server";
import { Permission } from "@/lib/permissions";
import { requireAccess } from "@/lib/require-access";
import { selectBranch } from "@/lib/branch";
import { mondayOf, addDaysIso, rangeForWeek, todayIso } from "@/lib/date";
import { assignableStaff, can, leavePeople } from "@/lib/roles";
import ScheduleBoard from "@/components/schedule/ScheduleBoard";

export const metadata = { title: "Çizelge | Shiftle" };

type SearchParams = { week?: string; yeni?: string; taslak?: string };

// Vardiya çizelgesi. Şube global switcher'dan (cookie); hafta link-tabanlı (?week=).
export default async function SchedulePage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  await requireAccess(Permission.Schedule);
  const sp = await searchParams;

  let branches;
  try {
    branches = await getBranches();
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) redirect("/login?oturum=bitti");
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
  let me;
  let issues;
  let check;
  let templates;
  let covers;
  let skills;
  let documents;
  let commonTimes;
  try {
    [shifts, staff, positions, me, issues, check, templates, covers, skills, documents, commonTimes] = await Promise.all([
      getShifts(branchId, startIso, endIso),
      getStaff(),
      getPositions(),
      getMe(),
      getScheduleIssues(branchId, startIso, endIso),
      getLaborCheckSettings(),
      getScheduleTemplates(branchId),
      getOpenCovers(branchId),
      getSkillGaps(branchId, startIso, endIso).catch(() => []),
      getScheduleDocuments(branchId, startIso, endIso).catch(() => []),
      getCommonTimes(branchId, weekStart).catch(() => []),
    ]);
    // Pazar gecesi başlayıp bu haftaya sarkan vardiya önceki haftanındır; saatlerde iki kez sayılmasın.
    shifts = shifts.filter((s) => s.startTime.slice(0, 10) >= weekStart);
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) redirect("/login?oturum=bitti");
    throw e;
  }

  // İzin işleme listesi İzinler sayfasıyla aynı: şubeye göre süzülmemiş ekipten.
  const leaveList = can(me, Permission.TimeOff) ? leavePeople(me, staff) : [];

  // Müsaitlik ucu kişi başına çalışır (userId zorunlu); uyarıda notu gösterebilmek için hepsi çekilir.
  staff = assignableStaff(me, staff, branchId);
  // İzinler hücrede "İzinli" diye görünür; izin işi kapalı olan okuyamaz, alınamazsa tablo yine açılır.
  const seesLeave = can(me, Permission.TimeOff);
  const [availabilities, leaves] = await Promise.all([
    Promise.all(staff.map((s) => getAvailabilities(s.id))).then((r) => r.flat()),
    seesLeave ? Promise.all(staff.map((s) => getTimeOffOf(s.id))).then((r) => r.flat()).catch(() => null) : [],
  ]);

  // Fazla mesai eşiği/çarpanı maliyet tahmini için; okuma yetkisi yoksa (asistan) yasal varsayılan.
  const ot = await getOvertimeSettings().catch(() => null);
  const overtime = {
    thresholdHours: ot?.weeklyOvertimeThresholdHours ?? 45,
    multiplier: ot?.overtimeMultiplier ?? 1.5,
    breakAfterHours: ot?.autoBreakAfterHours ?? 0,
    breakMinutes: ot?.autoBreakMinutes ?? 0,
  };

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
      openNew={sp.yeni === "1" && weekStart === thisMonday}
      showDrafts={sp.taslak === "1"}
      initialShifts={shifts}
      initialIssues={issues}
      initialCovers={covers}
      initialSkills={skills}
      initialDocuments={documents}
      weekStartIso={weekStart}
      branchId={branchId}
      branchName={branch.name}
      todayStr={today}
      hrefs={{ prev: hrefFor(prevWeek), next: hrefFor(nextWeek), current: hrefFor(thisMonday) }}
      staff={staff}
      positions={positions}
      previousShifts={previousShifts}
      templates={templates}
      availabilities={availabilities}
      timeOff={leaves ?? []}
      leaveCheck={!seesLeave ? "hidden" : leaves ? "ok" : "failed"}
      commonTimes={commonTimes}
      leavePeople={leaveList}
      overtime={overtime}
      showCost={can(me, Permission.Pay)}
      showBreakHint={check.mode !== 0}
    />
  );
}
