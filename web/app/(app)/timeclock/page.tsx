import { Building2 } from "lucide-react";
import { EmptyState } from "@/components/ui";
import { getTimeClocks, getBranches, getMe } from "@/lib/api-server";
import { selectBranch } from "@/lib/branch";
import TimeClockBoard from "@/components/timeclock/TimeClockBoard";
import { Metadata } from "next";

export const metadata: Metadata = {
  title: "Puantaj | Shiftle",
};

export default async function TimeClockPage() {
  const [branches, me] = await Promise.all([getBranches(), getMe()]);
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

  // Şubenin tüm puantaj kayıtları (yönetici görünümü).
  const clocks = await getTimeClocks(branch.id, false);

  return (
    <TimeClockBoard
      initialClocks={clocks}
      branchId={branch.id}
      meId={me.userId}
    />
  );
}
