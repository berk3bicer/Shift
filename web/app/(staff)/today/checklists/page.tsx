import { Building2 } from "lucide-react";
import { getChecklistRun, getChecklistRuns, getChecklists, getMe, getMyShifts } from "@/lib/api-server";
import { addDaysIso, nowWallClock } from "@/lib/date";
import { listsFor } from "@/lib/checklist";
import { workingBranch } from "@/lib/staff-branch";
import { EmptyState, PageHeader } from "@/components/ui";
import StaffChecklists from "@/components/staff/StaffChecklists";

export const metadata = { title: "Kontrol listeleri | Shiftle" };

// Kapanış gece yarısını geçebilir: bu saate kadar dünün bitmemiş listeleri de gösterilir.
const LATE_NIGHT_UNTIL = "06:00";

// Personel kontrol listeleri: şubenin bugünkü listelerini işaretler, başlamamış olanı başlatır.
export default async function StaffChecklistsPage() {
  const now = nowWallClock();
  const today = now.slice(0, 10);
  const yesterday = addDaysIso(today, -1);
  const [me, shifts] = await Promise.all([
    getMe(),
    getMyShifts(`${yesterday}T00:00:00.000Z`, `${addDaysIso(today, 1)}T00:00:00.000Z`),
  ]);
  const branch = workingBranch(me, shifts, now);

  const header = (
    <PageHeader
      keepDescription
      title="Kontrol listeleri"
      description={
        me.branches.length > 1 && branch
          ? `${branch.name} için bugünün listeleri.`
          : "Bugünün listeleri. İşaretlediğini ekibin de görür."
      }
    />
  );

  if (!branch) {
    return (
      <div>
        {header}
        <EmptyState
          bordered
          icon={<Building2 />}
          title="Bir şubeye bağlı değilsin"
          description="Yöneticin seni bir şubeye eklediğinde listeler burada görünür."
        />
      </div>
    );
  }

  const [checklists, todayRuns, lateRuns] = await Promise.all([
    getChecklists(),
    getChecklistRuns(branch.id, today),
    now.slice(11) < LATE_NIGHT_UNTIL ? getChecklistRuns(branch.id, yesterday) : [],
  ]);
  // Liste ucu yalnız özet verir; maddeler her listenin detayından gelir (günde birkaç liste).
  const runs = await Promise.all(
    [...lateRuns.filter((r) => !r.completedAt), ...todayRuns].map((r) => getChecklistRun(r.id)),
  );

  return (
    <div>
      {header}
      <StaffChecklists
        checklists={listsFor(checklists, branch.id)}
        initialRuns={runs}
        branchId={branch.id}
        today={today}
        now={now}
        myId={me.userId}
      />
    </div>
  );
}
