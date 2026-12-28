import { Building2 } from "lucide-react";
import { EmptyState } from "@/components/ui";
import DayCloseBoard from "@/components/dayclose/DayCloseBoard";
import { getBranches, getDayClose, getDayCloseHistory } from "@/lib/api-server";
import { selectBranch } from "@/lib/branch";
import { nowWallClock } from "@/lib/date";
import { businessDay, pickDay } from "@/lib/day-close";
import { Permission } from "@/lib/permissions";
import { requireAccess } from "@/lib/require-access";

export const metadata = {
  title: "Günü Kapat | Shiftle",
};

export default async function DayClosePage({ searchParams }: { searchParams: Promise<{ date?: string }> }) {
  const [me, branches] = await Promise.all([requireAccess(Permission.DayClose), getBranches()]);
  const branch = await selectBranch(branches);
  if (!branch) {
    return (
      <EmptyState
        bordered
        icon={<Building2 />}
        title="Önce bir şube ekle"
        description="Bu ekranı kullanmak için en az bir şubeye ihtiyacın var."
      />
    );
  }

  const today = businessDay(nowWallClock());
  const date = pickDay((await searchParams).date, today);
  const [day, history] = await Promise.all([getDayClose(branch.id, date), getDayCloseHistory(branch.id).catch(() => null)]);

  return (
    <DayCloseBoard
      key={`${branch.id}-${date}`}
      day={day}
      history={history}
      branchId={branch.id}
      date={date}
      today={today}
      access={{ roles: me.roles, permissions: me.permissions }}
    />
  );
}
