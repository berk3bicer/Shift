import { getTasks, getBranches, getPositions, getStaff } from "@/lib/api-server";
import { selectBranch } from "@/lib/branch";
import { Building2 } from "lucide-react";
import { EmptyState } from "@/components/ui";
import TasksBoard from "@/components/tasks/TasksBoard";

export const metadata = {
  title: "Görevler | Shiftle",
};

export default async function TasksPage() {
  // Demo amaçlı ilk şubeyi alıyoruz
  const branches = await getBranches();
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
  const [tasks, positions, staff] = await Promise.all([
    getTasks(branch.id),
    getPositions(),
    getStaff()
  ]);

  return (
    <TasksBoard 
      initialTasks={tasks} 
      branch={branch} 
      positions={positions} 
      staff={staff} 
    />
  );
}
