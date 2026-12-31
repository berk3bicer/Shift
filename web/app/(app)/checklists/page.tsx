import { addDaysIso, nowWallClock } from "@/lib/date";
import { getBranches, getChecklistRun, getChecklistRuns, getChecklists, getMe, getPositions, getSectorPack } from "@/lib/api-server";
import { selectBranch } from "@/lib/branch";
import { listsFor } from "@/lib/checklist";
import { Building2 } from "lucide-react";
import { EmptyState } from "@/components/ui";
import { Permission } from "@/lib/permissions";
import { can, isOwner } from "@/lib/roles";
import ChecklistsBoard from "@/components/checklists/ChecklistsBoard";

export const metadata = {
  title: "Kontrol Listeleri | Shiftle",
};

export default async function ChecklistsPage({ searchParams }: { searchParams: Promise<{ date?: string }> }) {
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
  const now = nowWallClock();
  const today = now.slice(0, 10);
  const asked = (await searchParams).date ?? "";
  const valid = /^\d{4}-\d{2}-\d{2}$/.test(asked) && !Number.isNaN(Date.parse(asked)) && asked < today;
  const date = valid ? asked : today;

  // Liste ucu hafif özet döner; gösterilen günün maddeleri tek tek detaydan gelir (günde birkaç liste).
  const [checklists, summaries, history, me, positions] = await Promise.all([
    getChecklists(),
    getChecklistRuns(branch.id, date),
    getChecklistRuns(branch.id, addDaysIso(today, -7), addDaysIso(today, -1)),
    getMe(),
    getPositions(),
  ]);
  const initialRuns = await Promise.all(summaries.map((s) => getChecklistRun(s.id)));
  const canEdit = can(me, Permission.Checklists);
  // Hazır listeler yalnız düzenleyene; okunamazsa sayfa onsuz açılır.
  const pack = canEdit ? await getSectorPack().catch(() => null) : null;

  return (
    <ChecklistsBoard
      key={`${branch.id}-${date}`}
      checklists={listsFor(checklists, branch.id)}
      initialRuns={initialRuns}
      history={history}
      branch={branch}
      branches={branches}
      positions={positions}
      date={date}
      today={today}
      now={now}
      canEditTemplates={canEdit}
      allBranches={me.coversAll}
      isOwner={isOwner(me.roles)}
      presets={pack?.lists ?? []}
    />
  );
}
