import { Permission } from "@/lib/permissions";
import { requireAccess } from "@/lib/require-access";
import { loadPayroll } from "@/lib/payroll-data";
import PayrollBoard from "@/components/payroll/PayrollBoard";
import { can, isOwner } from "@/lib/roles";
import { Metadata } from "next";

export const metadata: Metadata = {
  title: "Bordro | Shiftle",
};

export default async function PayrollPage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const me = await requireAccess(Permission.Pay);
  const { records, staff, ...data } = await loadPayroll(me, (await searchParams).month);

  return (
    <PayrollBoard
      initialRecords={records}
      staff={staff}
      canClose={isOwner(me.roles)}
      decidableIds={can(me, Permission.ClockFix) ? staff.filter((s) => s.canDecide).map((s) => s.id) : []}
      {...data}
      canFixHours={can(me, Permission.TimeClock)}
    />
  );
}
