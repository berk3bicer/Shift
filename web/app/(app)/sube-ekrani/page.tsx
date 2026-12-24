import type { Metadata } from "next";
import { cookies } from "next/headers";
import { Building2 } from "lucide-react";
import ClockScreensBoard from "@/components/timeclock/ClockScreensBoard";
import { EmptyState } from "@/components/ui";
import { getBranches, getClockScreens } from "@/lib/api-server";
import { selectBranch } from "@/lib/branch";
import { Permission } from "@/lib/permissions";
import { requireAccess } from "@/lib/require-access";
import { SCREEN_COOKIE_NAME, readScreen } from "@/lib/screen-cookie";

export const metadata: Metadata = { title: "Şube Ekranı | Shiftle" };

export default async function ClockScreensPage() {
  const [branches, , store] = await Promise.all([getBranches(), requireAccess(Permission.ClockFix), cookies()]);
  const branch = await selectBranch(branches);
  if (!branch)
    return (
      <EmptyState
        bordered
        icon={<Building2 />}
        title="Önce bir şube ekle"
        description="Bu ekranı kullanmak için en az bir şubeye ihtiyacın var."
      />
    );
  return (
    <ClockScreensBoard
      key={branch.id}
      branchId={branch.id}
      branchName={branch.name}
      screens={await getClockScreens(branch.id)}
      thisId={readScreen(store.get(SCREEN_COOKIE_NAME)?.value)?.id ?? null}
    />
  );
}
