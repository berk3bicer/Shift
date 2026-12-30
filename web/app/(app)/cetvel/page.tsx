import type { Metadata } from "next";
import TimesheetBoard from "@/components/timesheet/TimesheetBoard";
import { getBranches, getTimesheet } from "@/lib/api-server";
import { selectBranch } from "@/lib/branch";
import { todayIso } from "@/lib/date";
import { pickMonth } from "@/lib/hours";
import { Permission } from "@/lib/permissions";
import { requireAccess } from "@/lib/require-access";
import { can, isOwner } from "@/lib/roles";

export const metadata: Metadata = {
  title: "Puantaj Cetveli | Shiftle",
};

export default async function TimesheetPage({ searchParams }: { searchParams: Promise<{ month?: string; sube?: string }> }) {
  const me = await requireAccess(Permission.Reports | Permission.Pay | Permission.TimeClock);
  const { month: asked, sube } = await searchParams;
  const today = todayIso();
  const month = pickMonth(asked, today);
  const branches = await getBranches();
  const branch = await selectBranch(branches);
  // Üstteki şube seçicisine uyar; "Bütün şubeler" adresten gelir.
  const allBranches = sube === "tumu" || !branch;
  const data = await getTimesheet(month, allBranches ? undefined : branch.id);

  return (
    <TimesheetBoard
      key={`${month}-${allBranches ? "tumu" : branch?.id}`}
      data={data}
      month={month}
      isCurrent={month === today.slice(0, 7)}
      branches={branches.length}
      branchId={branch?.id ?? ""}
      branchName={branch?.name ?? null}
      allBranches={allBranches}
      owner={isOwner(me.roles)}
      canOpenClocks={can(me, Permission.TimeClock)}
      canExport={can(me, Permission.Reports | Permission.Pay | Permission.ClockFix)}
      canPay={can(me, Permission.Pay)}
      meId={me.userId}
    />
  );
}
