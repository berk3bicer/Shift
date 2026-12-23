import { Building2 } from "lucide-react";
import { getBranches, getPulseWeek } from "@/lib/api-server";
import { selectBranch } from "@/lib/branch";
import { mondayOf, thisMondayIso } from "@/lib/date";
import { Permission } from "@/lib/permissions";
import { requireAccess } from "@/lib/require-access";
import { isOwner } from "@/lib/roles";
import { EmptyState } from "@/components/ui";
import PulseBoard from "@/components/pulse/PulseBoard";

export const metadata = { title: "Nabız ve Takdir | Shiftle" };

export default async function PulsePage({ searchParams }: { searchParams: Promise<{ week?: string | string[] }> }) {
  const me = await requireAccess(Permission.Pulse);
  const branches = await getBranches();
  const branch = await selectBranch(branches);
  if (!branch)
    return <EmptyState bordered icon={<Building2 />} title="Önce bir şube ekle" description="Bu ekranı kullanmak için en az bir şubeye ihtiyacın var." />;

  const { week } = await searchParams;
  const asked = typeof week === "string" && /^\d{4}-\d{2}-\d{2}$/.test(week) && !Number.isNaN(Date.parse(week)) ? mondayOf(new Date(`${week}T00:00:00.000Z`)) : null;
  const monday = asked && asked < thisMondayIso() ? asked : thisMondayIso();

  return <PulseBoard key={`${branch.id}-${monday}`} week={await getPulseWeek(branch.id, monday)} branch={branch} isOwner={isOwner(me.roles)} />;
}
