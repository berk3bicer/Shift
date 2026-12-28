import { Permission } from "@/lib/permissions";
import { requireAccess } from "@/lib/require-access";
import { getOvertimeRecords, getOvertimeSettings, getOvertimeSummary, getPayItems, getReadiness, getStaff } from "@/lib/api-server";
import PayrollBoard from "@/components/payroll/PayrollBoard";
import { can, canSeePay, isOwner } from "@/lib/roles";
import type { OvertimeSummaryDto } from "@/lib/types";
import { todayIso } from "@/lib/date";
import { Metadata } from "next";

export const metadata: Metadata = {
  title: "Bordro | Shiftle",
};

export default async function PayrollPage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const me = await requireAccess(Permission.Pay);
  const { month } = await searchParams;
  const [records, everyone, settings] = await Promise.all([
    getOvertimeRecords(),
    getStaff(),
    getOvertimeSettings().catch(() => null),
  ]);
  const staff = everyone.filter((s) => canSeePay(me, s)); // diğer yöneticilerin ve eğitmenin bordrosu sahibe açık
  const requireOvertimeApproval = settings?.requireOvertimeApproval ?? false;

  // Onaylanmamış ay puantajdan canlı hesaplanır: sahip neyi onayladığını görür, ay içinde de
  // takip eder. Fazla mesai onayı açıksa haftaların onay durumu da bu özetten gelir.
  // Biri alınamazsa o satır "Hesaplanmadı" kalır, sayfa açılır.
  // Seçili ay ?month=yyyy-MM ile gelir (geçersizse içinde bulunulan ay): eski dönemler de onaylanabilir.
  const summaryMonth = month && /^\d{4}-(0[1-9]|1[0-2])$/.test(month) ? month : todayIso().slice(0, 7);
  const [y, m] = summaryMonth.split("-").map(Number);
  const from = `${summaryMonth}-01`;
  const to = `${summaryMonth}-${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, "0")}`;
  const locked = new Set(records.filter((r) => r.isLocked && r.periodStart === from).map((r) => r.userId));
  const live = staff.filter((s) => requireOvertimeApproval || !locked.has(s.id));
  const summaries = (await Promise.all(live.map((s) => getOvertimeSummary(s.id, from, to).catch(() => null))))
    .filter((r): r is OvertimeSummaryDto => r !== null);

  const [payData, readiness] = await Promise.all([
    getPayItems(summaryMonth).catch(() => null),
    getReadiness(summaryMonth).catch(() => null),
  ]);

  return (
    <PayrollBoard
      initialRecords={records}
      staff={staff}
      canClose={isOwner(me.roles)}
      decidableIds={can(me, Permission.ClockFix) ? staff.filter((s) => s.canDecide).map((s) => s.id) : []}
      requireOvertimeApproval={requireOvertimeApproval}
      summaries={summaries}
      summaryMonth={summaryMonth}
      payData={payData}
      readiness={readiness}
      canFixHours={can(me, Permission.TimeClock)}
    />
  );
}
