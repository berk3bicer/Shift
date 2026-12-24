import { Building2 } from "lucide-react";
import { EmptyState } from "@/components/ui";
import { getTimeClocks, getBranches, getClockRule, getClockScreens, getOvertimeSettings, getStaff } from "@/lib/api-server";
import { selectBranch } from "@/lib/branch";
import { addDaysIso, thisMondayIso, todayIso } from "@/lib/date";
import { pickMonth, shiftMonth } from "@/lib/hours";
import { Permission } from "@/lib/permissions";
import { requireAccess } from "@/lib/require-access";
import { can, isOwner } from "@/lib/roles";
import TimeClockBoard from "@/components/timeclock/TimeClockBoard";
import { Metadata } from "next";

export const metadata: Metadata = {
  title: "Puantaj | Shiftle",
};

// Ayar okuma yetkisi olmayan roller (kıdemli) için yasal varsayılanlar; QR kuralını herkes okuyabilir.
const DEFAULT_SETTINGS = {
  weeklyOvertimeThresholdHours: 45, overtimeMultiplier: 1.5, nightMultiplier: 1, nightStart: "20:00",
  nightEnd: "06:00", weekendMultiplier: 1, holidayMultiplier: 1, lateGraceMinutes: 5,
  earlyLeaveGraceMinutes: 5, requireQrClock: true, clockRoundingMinutes: 0, autoBreakAfterHours: 0,
  autoBreakMinutes: 30, requireOvertimeApproval: false, premiumOnlyAffectedHours: false,
  requireLateLeaveApproval: true, lateLeaveGraceMinutes: 15,
};

export default async function TimeClockPage({ searchParams }: { searchParams: Promise<{ qr?: string; month?: string }> }) {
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

  // Seçilen ayın kayıtları. İçinde bulunulan ayda "Bu hafta" önceki aydan başlayabilir ve
  // çıkışı unutulmuş eski kayıt da görünmelidir.
  const { qr, month: asked } = await searchParams;
  const today = todayIso();
  const month = pickMonth(asked, today);
  const isCurrent = month === today.slice(0, 7);
  const first = `${month}-01`;
  const monday = thisMondayIso();
  const from = isCurrent && monday < first ? monday : first;
  const to = addDaysIso(`${shiftMonth(month, 1)}-01`, -1);
  const [clocks, settings, staff] = await Promise.all([getTimeClocks(branch.id, from, to, isCurrent), getOvertimeSettings().catch(async () => ({ ...DEFAULT_SETTINGS, requireQrClock: (await getClockRule()).requireQr })), getStaff()]);

  const fixer = can(me, Permission.ClockFix);
  // Kodu gösteren cihaz kurulmadıysa bütün girişler onaya düşer; kurabilecek kişiye söylenir.
  const screens = fixer && settings.requireQrClock ? await getClockScreens(branch.id).catch(() => null) : null;
  const decidable = fixer ? staff.filter((s) => s.canDecide) : [];

  return (
    <TimeClockBoard
      key={month}
      month={month}
      isCurrent={isCurrent}
      initialClocks={clocks}
      branchId={branch.id}
      branchName={branch.name}
      settings={settings}
      meId={me.userId}
      openQr={qr === "1"}
      noScreen={screens?.length === 0}
      decidableIds={decidable.map((s) => s.id)}
      addable={fixer ? decidable.filter((s) => s.branchIds.includes(branch.id) && s.inviteAccepted && !s.erasedAt).map(({ id, fullName }) => ({ id, fullName })) : null}
      isOwner={isOwner(me.roles)}
    />
  );
}
