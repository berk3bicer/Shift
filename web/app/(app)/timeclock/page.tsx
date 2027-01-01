import { Building2 } from "lucide-react";
import { EmptyState } from "@/components/ui";
import { getApprovedTimeOff, getShifts, getTimeClocks, getBranches, getClockRule, getClockScreens, getOvertimeSettings, getStaff } from "@/lib/api-server";
import { selectBranch } from "@/lib/branch";
import { addDaysIso, nowWallClock, todayIso } from "@/lib/date";
import { Permission } from "@/lib/permissions";
import { requireAccess } from "@/lib/require-access";
import { can } from "@/lib/roles";
import { CLOCK_USE_DAYS, readPeriod } from "@/lib/timeclock-view";
import TimeClockBoard from "@/components/timeclock/TimeClockBoard";
import { Metadata } from "next";

export const metadata: Metadata = {
  title: "Puantaj | Shiftle",
};

// Ayar okuma yetkisi olmayan roller (kıdemli) için yasal varsayılanlar; QR ve mola kuralını herkes okuyabilir (rule).
const DEFAULT_SETTINGS = {
  weeklyOvertimeThresholdHours: 45, overtimeMultiplier: 1.5, nightMultiplier: 1, nightStart: "20:00",
  nightEnd: "06:00", weekendMultiplier: 1, holidayMultiplier: 1, lateGraceMinutes: 5,
  earlyLeaveGraceMinutes: 5, requireQrClock: true, trackBreaks: true, clockRoundingMinutes: 0, autoBreakAfterHours: 0,
  autoBreakMinutes: 30, requireOvertimeApproval: false, premiumOnlyAffectedHours: false,
  requireLateLeaveApproval: true, lateLeaveGraceMinutes: 15,
};

type Query = { qr?: string; month?: string; from?: string; to?: string };

export default async function TimeClockPage({ searchParams }: { searchParams: Promise<Query> }) {
  const [branches, me] = await Promise.all([getBranches(), requireAccess(Permission.TimeClock)]);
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

  // Dönem adresten gelir (gün, hafta, ay ya da aralık); kişi ve kayıt türü ekranda süzülür.
  const { qr, ...asked } = await searchParams;
  const today = todayIso();
  const period = readPeriod(asked, today);
  const isCurrent = period.from <= today && today <= period.to;
  const seesLeave = can(me, Permission.TimeOff);
  // Dönemden önceki kayıtlar listede görünmez; puantajın kullanıldığını ve gece yarısı vardiyasına erken gireni bilmek için okunur.
  const [clocks, live, settings, staff, rule, leaves, shifts] = await Promise.all([
    getTimeClocks(branch.id, addDaysIso(period.from, -CLOCK_USE_DAYS), period.to, isCurrent),
    // Eski bir tarihe bakarken de kendi düğmelerin ve karar bekleyenler bugüne göredir.
    isCurrent ? null : getTimeClocks(branch.id, today, today, true),
    getOvertimeSettings().catch(() => DEFAULT_SETTINGS),
    getStaff(),
    getClockRule(),
    seesLeave ? getApprovedTimeOff(period.from, period.to).catch(() => null) : null,
    seesLeave ? getShifts(branch.id, `${period.from}T00:00:00.000Z`, `${addDaysIso(period.to, 1)}T00:00:00.000Z`).catch(() => []) : [],
  ]);
  const team = staff.filter((s) => s.branchIds.includes(branch.id));
  const here = new Set(team.map((s) => s.id));

  const fixer = can(me, Permission.ClockFix);
  // Kodu gösteren cihaz kurulmadıysa bütün girişler onaya düşer; kurabilecek kişiye söylenir.
  const screens = fixer && rule.requireQr ? await getClockScreens(branch.id).catch(() => null) : null;
  const decidable = fixer ? staff.filter((s) => s.canDecide) : [];

  return (
    <TimeClockBoard
      period={period}
      today={today}
      now={nowWallClock()}
      clocks={clocks}
      live={live ?? clocks}
      leaves={leaves?.filter((l) => here.has(l.userId)) ?? null}
      shifts={shifts}
      // Yalnız izinlerini gördüğüm kişilere "giriş yapmadı" denir.
      watchedIds={leaves ? staff.filter((s) => s.canDecide).map((s) => s.id) : []}
      team={team.filter((s) => !s.erasedAt).map(({ id, fullName }) => ({ id, fullName }))}
      branchId={branch.id}
      branchName={branch.name}
      settings={settings}
      rule={rule}
      meId={me.userId}
      openQr={qr === "1"}
      noScreen={screens?.length === 0}
      decidableIds={decidable.map((s) => s.id)}
      addable={fixer ? decidable.filter((s) => s.branchIds.includes(branch.id) && !s.erasedAt).map(({ id, fullName }) => ({ id, fullName })) : null}
    />
  );
}
