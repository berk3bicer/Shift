import { Building2 } from "lucide-react";
import { getBranches, getChecklists, getLogbook } from "@/lib/api-server";
import { selectBranch } from "@/lib/branch";
import { listsFor } from "@/lib/checklist";
import { todayIso } from "@/lib/date";
import { Permission } from "@/lib/permissions";
import { requireAccess } from "@/lib/require-access";
import { can } from "@/lib/roles";
import { EmptyState } from "@/components/ui";
import LogbookBoard from "@/components/hygiene/LogbookBoard";

export const metadata = { title: "Hijyen Defteri | Shiftle" };

// Deftere yazılan listelerin aylık dökümü; ekranda okunur, denetim için yazdırılır.
export default async function HygienePage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const [me, branches] = await Promise.all([requireAccess(Permission.Hygiene), getBranches()]);
  if (branches.length === 0) {
    return (
      <EmptyState
        bordered
        icon={<Building2 />}
        title="Önce bir şube ekle"
        description="Bu ekranı kullanmak için en az bir şubeye ihtiyacın var."
      />
    );
  }

  const branch = (await selectBranch(branches))!;
  const today = todayIso();
  const asked = (await searchParams).month ?? "";
  const month = /^20\d{2}-(0[1-9]|1[0-2])$/.test(asked) && asked <= today.slice(0, 7) ? asked : today.slice(0, 7);
  const [y, m] = month.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();

  const [book, checklists] = await Promise.all([
    getLogbook(branch.id, `${month}-01`, `${month}-${last}`),
    getChecklists(),
  ]);

  return (
    <LogbookBoard
      key={`${branch.id}-${month}`}
      book={book}
      month={month}
      today={today}
      hasList={listsFor(checklists, branch.id).some((c) => c.inLogbook)}
      canEdit={can(me, Permission.Checklists)}
    />
  );
}
