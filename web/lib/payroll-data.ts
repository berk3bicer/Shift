import "server-only";
import { getOvertimeRecords, getOvertimeSettings, getOvertimeSummary, getPayItems, getReadiness, getStaff } from "./api-server";
import { todayIso } from "./date";
import { canSeePay } from "./roles";
import type { MeResponse, OvertimeSummaryDto } from "./types";

// Bordro ekranının ve yazdırma sayfasının ortak verisi.
export async function loadPayroll(me: MeResponse, month: string | undefined) {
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

  return { records, staff, requireOvertimeApproval, summaries, summaryMonth, payData, readiness };
}
