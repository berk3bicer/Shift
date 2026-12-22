import { getMyTasks } from "@/lib/api-server";
import { PageHeader } from "@/components/ui";
import StaffTasks from "@/components/staff/StaffTasks";

export const metadata = { title: "Görevlerim | Shiftle" };

// Personel "Görevlerim" — GET /api/tasks/mine (kendine ya da pozisyonuna atanmış). İlerletme move ucundan.
export default async function StaffTasksPage() {
  const tasks = await getMyTasks();

  return (
    <div>
      <PageHeader title="Görevlerim" description="Sana ve pozisyonuna atanan işler. Başladığında ve bitirdiğinde durumu güncelle." />
      <StaffTasks initialTasks={tasks} />
    </div>
  );
}
