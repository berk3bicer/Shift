import type { Metadata } from "next";
import PrintSlips from "@/components/payroll/PrintSlips";
import { getTimesheet } from "@/lib/api-server";
import { todayIso } from "@/lib/date";
import { loadPayroll } from "@/lib/payroll-data";
import { Permission } from "@/lib/permissions";
import { requireAccess } from "@/lib/require-access";

export const metadata: Metadata = {
  title: "Bordro yazdır | Shiftle",
};

export default async function PayrollPrintPage({ searchParams }: { searchParams: Promise<{ month?: string; kisi?: string }> }) {
  const me = await requireAccess(Permission.Pay);
  const { month, kisi } = await searchParams;
  const data = await loadPayroll(me, month);
  const sheet = await getTimesheet(data.summaryMonth).catch(() => null);

  return (
    <PrintSlips
      key={`${data.summaryMonth}-${kisi ?? ""}`}
      staff={data.staff}
      records={data.records}
      summaries={data.summaries}
      month={data.summaryMonth}
      payData={data.payData}
      businessName={data.readiness?.businessName ?? sheet?.businessName ?? ""}
      sheet={sheet}
      person={kisi ?? ""}
      today={todayIso()}
    />
  );
}
