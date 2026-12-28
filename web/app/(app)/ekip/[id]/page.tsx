import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  getBranches, getLeaveBalances, getPersonDocuments, getPositions, getRoles, getStaff, getStaffDetail, getStaffLists,
} from "@/lib/api-server";
import { Permission } from "@/lib/permissions";
import { requireAccess } from "@/lib/require-access";
import { can, isOwner } from "@/lib/roles";
import PersonBoard from "@/components/team/PersonBoard";

export const metadata: Metadata = { title: "Kişi | Shiftle" };

// Kişi sayfası: bilgiler, belgeler, işe giriş ve ayrılış. Sekmeyi yalnız yetkisi olan görür; kuralı sunucuda.
export default async function PersonPage({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireAccess(Permission.Team | Permission.Documents);
  const { id } = await params;
  const staff = await getStaff();
  const member = staff.find((m) => m.id === id);
  if (!member || member.erasedAt) notFound();

  const team = can(me, Permission.Team);
  const decides = member.canDecide;
  const [branches, positions, roles, documents, lists, detail, balances] = await Promise.all([
    getBranches(),
    getPositions(),
    isOwner(me.roles) ? getRoles() : [],
    // Açamayacağı kişide sunucu reddeder; o sekme hiç çıkmaz.
    can(me, Permission.Documents) ? getPersonDocuments(id).catch(() => null) : null,
    team && decides ? getStaffLists(id).catch(() => null) : null,
    team ? getStaffDetail(id).catch(() => null) : null,
    can(me, Permission.TimeOff) && decides ? getLeaveBalances().catch(() => []) : [],
  ]);

  return (
    <PersonBoard
      key={member.id}
      member={member}
      detail={detail}
      me={me}
      branches={branches}
      positions={positions}
      roles={roles}
      documents={documents}
      lists={lists}
      leave={balances.find((b) => b.userId === id) ?? null}
    />
  );
}
