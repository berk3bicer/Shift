import { Permission } from "@/lib/permissions";
import { requireAccess } from "@/lib/require-access";
import { getOvertimeRecords, getOvertimeSettings, getOvertimeSummary, getStaff } from "@/lib/api-server";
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

  // Fazla mesai onayı açıksa içinde bulunulan ayın canlı haftalık özetini çek
  // (onay durumu yalnız canlı özetten gelir). Hata olursa onay paneli boş kalır.
  // Seçili ay ?month=yyyy-MM ile gelir (geçersizse içinde bulunulan ay): eski dönemler de onaylanabilir.
  const summaryMonth = month && /^\d{4}-(0[1-9]|1[0-2])$/.test(month) ? month : todayIso().slice(0, 7);
  let summaries: OvertimeSummaryDto[] = [];
  if (requireOvertimeApproval) {
    const [y, m] = summaryMonth.split("-").map(Number);
    const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const from = `${summaryMonth}-01`;
    const to = `${summaryMonth}-${String(lastDay).padStart(2, "0")}`;
    const results = await Promise.all(staff.map((s) => getOvertimeSummary(s.id, from, to).catch(() => null)));
    summaries = results.filter((r): r is OvertimeSummaryDto => r !== null);
  }

  return (
    <PayrollBoard
      initialRecords={records}
      staff={staff}
      canClose={isOwner(me.roles)}
      decidableIds={can(me, Permission.ClockFix) ? staff.filter((s) => s.canDecide).map((s) => s.id) : []}
      requireOvertimeApproval={requireOvertimeApproval}
      summaries={summaries}
      summaryMonth={summaryMonth}
    />
  );
}
