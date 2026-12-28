import { getTasks, getBranches, getPositions, getStaff, getFavoriteTasks } from "@/lib/api-server";
import { selectBranch } from "@/lib/branch";
import { Building2 } from "lucide-react";
import { EmptyState } from "@/components/ui";
import { Permission } from "@/lib/permissions";
import { requireAccess } from "@/lib/require-access";
import { assignableStaff } from "@/lib/roles";
import TasksBoard from "@/components/tasks/TasksBoard";

export const metadata = {
  title: "Görevler | Shiftle",
};

export default async function TasksPage({ searchParams }: { searchParams: Promise<{ yeni?: string }> }) {
  const [me, branches] = await Promise.all([requireAccess(Permission.Tasks), getBranches()]);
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

  // Verileri paralel çek
  const [tasks, positions, staff, favorites] = await Promise.all([
    getTasks(branch.id),
    getPositions(),
    getStaff(),
    getFavoriteTasks().catch(() => []),
  ]);

  return (
    <TasksBoard 
      openNew={(await searchParams).yeni === "1"}
      initialTasks={tasks} 
      favorites={favorites}
      branch={branch} 
      positions={positions} 
      staff={assignableStaff(me, staff, branch.id).filter((s) => !s.erasedAt)}
    />
  );
}
