import type { Metadata } from "next";
import PayrollFileBoard from "@/components/payroll-file/PayrollFileBoard";
import { getBranches, getPayrollFile } from "@/lib/api-server";
import { selectBranch } from "@/lib/branch";
import { todayIso } from "@/lib/date";
import { pickMonth } from "@/lib/hours";
import { previousMonth } from "@/lib/payroll-file";
import { Permission } from "@/lib/permissions";
import { requireAccess } from "@/lib/require-access";

export const metadata: Metadata = {
  title: "Bordro dosyası | Shiftle",
};

export default async function PayrollFilePage({ searchParams }: { searchParams: Promise<{ month?: string; sube?: string }> }) {
  await requireAccess(Permission.Pay);
  const { month: asked, sube } = await searchParams;
  const today = todayIso();
  const month = pickMonth(asked ?? previousMonth(today), today);
  const branches = await getBranches();
  const branch = await selectBranch(branches);
  // Bordro işletme geneli hazırlanır; tek şube ayrıca seçilir.
  const allBranches = sube !== "tek" || !branch;
  const data = await getPayrollFile(month, allBranches ? undefined : branch.id);

  return (
    // key: ay ya da şube değişince yüklenen dosya bellekten de gider.
    <PayrollFileBoard
      key={`${month}-${allBranches ? "tumu" : branch.id}`}
      data={data}
      month={month}
      isCurrent={month === today.slice(0, 7)}
      branches={branches.length}
      branchId={allBranches ? null : branch.id}
      branchName={branch?.name ?? null}
    />
  );
}
