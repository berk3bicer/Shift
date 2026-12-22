import { Building2 } from "lucide-react";
import { getMe, getMyShifts, getShiftNotes } from "@/lib/api-server";
import { addDaysIso, nowWallClock } from "@/lib/date";
import { workingBranch } from "@/lib/staff-branch";
import { EmptyState, PageHeader } from "@/components/ui";
import StaffNotes from "@/components/staff/StaffNotes";

export const metadata = { title: "Vardiya defteri | Shiftle" };

const DAYS = 7;

// Personel vardiya defteri: şubenin son 7 günlük notları + yeni not.
export default async function StaffNotesPage() {
  const now = nowWallClock();
  const today = now.slice(0, 10);
  const [me, shifts] = await Promise.all([
    getMe(),
    getMyShifts(`${addDaysIso(today, -1)}T00:00:00.000Z`, `${addDaysIso(today, 1)}T00:00:00.000Z`),
  ]);
  const branch = workingBranch(me, shifts, now);

  return (
    <div>
      <PageHeader
        title="Vardiya defteri"
        description={
          me.branches.length > 1 && branch
            ? `${branch.name} ekibinin birbirine bıraktığı notlar, son ${DAYS} gün.`
            : `Ekibin birbirine bıraktığı notlar, son ${DAYS} gün.`
        }
      />
      {branch ? (
        <StaffNotes
          notes={await getShiftNotes(branch.id, addDaysIso(today, 1 - DAYS), today)}
          branchId={branch.id}
          today={today}
          userId={me.userId}
        />
      ) : (
        <EmptyState
          bordered
          icon={<Building2 />}
          title="Bir şubeye bağlı değilsin"
          description="Yöneticin seni bir şubeye eklediğinde notlar burada görünür."
        />
      )}
    </div>
  );
}
