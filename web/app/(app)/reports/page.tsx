import { requireManager } from "@/lib/require-manager";
import { getOvertimeSummary, getStaff } from "@/lib/api-server";
import OvertimeSummaryBoard from "@/components/reports/OvertimeSummaryBoard";
import { todayIso } from "@/lib/date";
import { Metadata } from "next";

export const metadata: Metadata = {
  title: "Raporlar | Shiftle",
};

export default async function ReportsPage() {
  // Backend summary ucu TEK personel hesaplar (userId zorunlu). Ekip tablosu için
  // her personel için paralel çağırıyoruz (Availability ile aynı N+1 deseni).
  // İçinde bulunulan ayın ilk ve son günü (date-only "yyyy-MM-dd"). Ay seçici Faz 2
  // (server component; seçici client'a çevirmeyi gerektirir — şimdilik doğru ay yeter).
  await requireManager();
  const [y, mm] = todayIso().split("-").map(Number);
  const m = mm - 1; // 0-indexed
  const pad = (n: number) => String(n).padStart(2, "0");
  const lastDay = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  const from = `${y}-${pad(m + 1)}-01`;
  const to = `${y}-${pad(m + 1)}-${pad(lastDay)}`;

  const staff = await getStaff();
  const summaries = await Promise.all(
    staff.map((s) => getOvertimeSummary(s.id, from, to))
  );

  return (
    <OvertimeSummaryBoard summaries={summaries} periodStart={from} periodEnd={to} />
  );
}
