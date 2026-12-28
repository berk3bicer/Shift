import type { Metadata } from "next";
import AdvancesBoard from "@/components/advances/AdvancesBoard";
import { getAdvanceSettings, getPayItems, getStaff } from "@/lib/api-server";
import { todayIso } from "@/lib/date";
import { shiftMonth } from "@/lib/hours";
import { Permission } from "@/lib/permissions";
import { requireAccess } from "@/lib/require-access";
import { canSeePay } from "@/lib/roles";

export const metadata: Metadata = {
  title: "Avans ve Ek Ödeme | Shiftle",
};

export default async function AdvancesPage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const me = await requireAccess(Permission.Pay);
  const current = todayIso().slice(0, 7);
  const lastMonth = shiftMonth(current, 12);
  const asked = (await searchParams).month;
  const month = asked && /^20\d{2}-(0[1-9]|1[0-2])$/.test(asked) && asked <= lastMonth ? asked : current;
  const [data, everyone, settings] = await Promise.all([getPayItems(month), getStaff(), getAdvanceSettings().catch(() => null)]);

  return (
    <AdvancesBoard
      key={month}
      data={data}
      month={month}
      lastMonth={lastMonth}
      people={everyone.filter((s) => !s.erasedAt && canSeePay(me, s)).map((s) => ({ id: s.id, name: s.fullName }))}
      allowRequests={settings?.allowAdvanceRequests ?? null}
    />
  );
}
