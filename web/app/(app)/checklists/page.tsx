import { todayIso } from "@/lib/date";
import { getChecklists, getChecklistRuns, getChecklistRun, getBranches, getMe } from "@/lib/api-server";
import { selectBranch } from "@/lib/branch";
import { Building2 } from "lucide-react";
import { EmptyState } from "@/components/ui";
import { isManager } from "@/lib/roles";
import ChecklistsBoard from "@/components/checklists/ChecklistsBoard";

export const metadata = {
  title: "Kontrol Listeleri | Shiftle",
};

export default async function ChecklistsPage() {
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

  // Bugünün tarihi
  const today = todayIso(); // İstanbul — gece 00–03 arası dünü vermesin

  // Liste ucu hafif özet döner (madde yok). Pano maddeleri inline işaretlediği için
  // her özet için tam detayı (madde + kim/ne zaman + foto) çekeriz — bounded N+1
  // (günde birkaç çalıştırma). Availability'deki per-user deseninin aynısı.
  const [checklists, summaries, me] = await Promise.all([
    getChecklists(),
    getChecklistRuns(branch.id, today),
    getMe(),
  ]);

  const initialRuns = await Promise.all(
    summaries.map((s) => getChecklistRun(s.id))
  );

  return (
    <ChecklistsBoard
      checklists={checklists}
      initialRuns={initialRuns}
      branch={branch}
      runDate={today}
      canEditTemplates={isManager(me.roles)}
    />
  );
}
