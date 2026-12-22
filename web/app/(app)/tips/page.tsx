import { Building2 } from "lucide-react";
import { getBranches, getTipBoard } from "@/lib/api-server";
import { selectBranch } from "@/lib/branch";
import { todayIso } from "@/lib/date";
import { requireManager } from "@/lib/require-manager";
import { isOwner } from "@/lib/roles";
import { EmptyState } from "@/components/ui";
import TipsBoard from "@/components/tips/TipsBoard";

export const metadata = { title: "Bahşiş | Shiftle" };

export default async function TipsPage() {
  const [me, branches] = await Promise.all([requireManager(), getBranches()]);
  const branch = await selectBranch(branches);
  if (!branch)
    return <EmptyState bordered icon={<Building2 />} title="Önce bir şube ekle" description="Bu ekranı kullanmak için en az bir şubeye ihtiyacın var." />;
  return (
    <TipsBoard key={branch.id} branchId={branch.id} board={await getTipBoard(branch.id)} meId={me.userId} owner={isOwner(me.roles)} today={todayIso()} />
  );
}
