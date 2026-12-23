import { requireManager } from "@/lib/require-manager";
import { getStaff, getBranches, getPositions } from "@/lib/api-server";
import { selectBranch } from "@/lib/branch";
import TeamBoard from "@/components/team/TeamBoard";
import { Metadata } from "next";

export const metadata: Metadata = {
  title: "Ekip | Shiftle",
};

// Ekip yönetimi: pozisyonlar ve altında kişileri, davet, düzenleme, pasifleştirme.
// Guard (app)/layout.tsx'te: Staff bu route grubuna giremez → ek kontrol gerekmez.
export default async function TeamPage({ searchParams }: { searchParams: Promise<{ liste?: string }> }) {
  const me = await requireManager();
  const [staff, branches, positions] = await Promise.all([
    getStaff(),
    getBranches(),
    getPositions(),
  ]);

  const branch = await selectBranch(branches);

  return <TeamBoard branchId={branch?.id ?? null} staff={staff} branches={branches} positions={positions} me={me} openList={(await searchParams).liste === "1"} />;
}
