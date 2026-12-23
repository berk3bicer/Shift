import { Building2 } from "lucide-react";
import { getBranches, getPositions, getTrainingBoard } from "@/lib/api-server";
import { selectBranch } from "@/lib/branch";
import { Permission } from "@/lib/permissions";
import { requireAccess } from "@/lib/require-access";
import { can } from "@/lib/roles";
import { EmptyState } from "@/components/ui";
import TrainingBoard from "@/components/training/TrainingBoard";

export const metadata = { title: "Eğitim ve Beceri | Shiftle" };

export default async function TrainingPage() {
  const [branches, me, positions] = await Promise.all([getBranches(), requireAccess(Permission.Training), getPositions()]);
  const branch = await selectBranch(branches);
  if (!branch)
    return <EmptyState bordered icon={<Building2 />} title="Önce bir şube ekle" description="Bu ekranı kullanmak için en az bir şubeye ihtiyacın var." />;

  return (
    <TrainingBoard
      key={branch.id}
      board={await getTrainingBoard(branch.id)}
      branch={branch}
      branches={branches}
      positions={positions}
      canEdit={can(me, Permission.TrainingCards)}
      allBranches={me.coversAll}
    />
  );
}
