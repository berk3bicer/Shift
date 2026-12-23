import type { Metadata } from "next";
import { getOvertimeSettings, getOvertimeSummary, getPositions, getStaff } from "@/lib/api-server";
import { addDaysIso, todayIso } from "@/lib/date";
import { pickMonth, shiftMonth } from "@/lib/hours";
import { buildHoursReport } from "@/lib/hours-report";
import { requireManager } from "@/lib/require-manager";
import HoursReportBoard from "@/components/reports/HoursReportBoard";

export const metadata: Metadata = {
  title: "Raporlar | Shiftle",
};

export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  await requireManager();
  const today = todayIso();
  const month = pickMonth((await searchParams).month, today);
  const from = `${month}-01`;
  const to = addDaysIso(`${shiftMonth(month, 1)}-01`, -1);

  // Özet ucu TEK kişi hesaplar (userId zorunlu); ekip için kişi başına paralel çağrılır.
  // Biri alınamazsa sayfa hata verir: eksik kişiyle toplam yazmak yanlış rapor olur.
  const [staff, positions, settings] = await Promise.all([getStaff(), getPositions(), getOvertimeSettings().catch(() => null)]);
  const summaries = await Promise.all(staff.map((s) => getOvertimeSummary(s.id, from, to)));

  return (
    <HoursReportBoard
      key={month}
      report={buildHoursReport({ summaries, staff, positions, from, to })}
      month={month}
      isCurrent={month === today.slice(0, 7)}
      thresholdHours={settings?.weeklyOvertimeThresholdHours ?? 45}
    />
  );
}
