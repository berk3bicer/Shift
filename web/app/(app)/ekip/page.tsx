import { Permission } from "@/lib/permissions";
import { requireAccess } from "@/lib/require-access";
import { getStaff, getBranches, getPositions, getRoles } from "@/lib/api-server";
import { isOwner } from "@/lib/roles";
import { selectBranch } from "@/lib/branch";
import TeamBoard from "@/components/team/TeamBoard";
import { Metadata } from "next";

export const metadata: Metadata = {
  title: "Ekip | Shiftle",
};

// Ekip yönetimi: pozisyonlar ve altında kişileri, davet, düzenleme, pasifleştirme.
export default async function TeamPage({ searchParams }: { searchParams: Promise<{ liste?: string }> }) {
  const me = await requireAccess(Permission.Team);
  const [staff, branches, positions, roles] = await Promise.all([
    getStaff(),
    getBranches(),
    getPositions(),
    isOwner(me.roles) ? getRoles() : [],
  ]);

  const branch = await selectBranch(branches);

  return <TeamBoard branchId={branch?.id ?? null} staff={staff} branches={branches} positions={positions} roles={roles} me={me} openList={(await searchParams).liste === "1"} />;
}
