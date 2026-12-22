import { Building2 } from "lucide-react";
import { EmptyState } from "@/components/ui";
import { getTimeClocks, getBranches, getMe, getOvertimeSettings, getStaff } from "@/lib/api-server";
import { selectBranch } from "@/lib/branch";
import { canDecideFor } from "@/lib/roles";
import TimeClockBoard from "@/components/timeclock/TimeClockBoard";
import { Metadata } from "next";

export const metadata: Metadata = {
  title: "Puantaj | Shiftle",
};

// Ayar okuma yetkisi olmayan roller (kıdemli) için yasal varsayılanlar; yalnız ekran davranışını belirler.
const DEFAULT_SETTINGS = {
  weeklyOvertimeThresholdHours: 45, overtimeMultiplier: 1.5, nightMultiplier: 1, nightStart: "20:00",
  nightEnd: "06:00", weekendMultiplier: 1, holidayMultiplier: 1, lateGraceMinutes: 5,
  earlyLeaveGraceMinutes: 5, requireQrClock: false, clockRoundingMinutes: 0, autoBreakAfterHours: 0,
  autoBreakMinutes: 30, requireOvertimeApproval: false, premiumOnlyAffectedHours: false,
};

export default async function TimeClockPage({ searchParams }: { searchParams: Promise<{ qr?: string }> }) {
  const [branches, me] = await Promise.all([getBranches(), getMe()]);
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

  // Şubenin tüm puantaj kayıtları (yönetici görünümü).
  const [clocks, settings, staff] = await Promise.all([getTimeClocks(branch.id, false), getOvertimeSettings().catch(() => DEFAULT_SETTINGS), getStaff()]);

  return (
    <TimeClockBoard
      initialClocks={clocks}
      branchId={branch.id}
      branchName={branch.name}
      settings={settings}
      meId={me.userId}
      openQr={(await searchParams).qr === "1"}
      decidableIds={staff.filter((s) => canDecideFor(me, s)).map((s) => s.id)}
    />
  );
}
