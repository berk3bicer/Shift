import { Building2 } from "lucide-react";
import { getBranches, getDocumentBoard, getPositions } from "@/lib/api-server";
import { selectBranch } from "@/lib/branch";
import { Permission } from "@/lib/permissions";
import { requireAccess } from "@/lib/require-access";
import { isOwner } from "@/lib/roles";
import { EmptyState } from "@/components/ui";
import DocumentsBoard from "@/components/documents/DocumentsBoard";

export const metadata = { title: "Belgeler | Shiftle" };

export default async function DocumentsPage() {
  const me = await requireAccess(Permission.Documents);
  const [branches, positions] = await Promise.all([getBranches(), getPositions()]);
  const branch = await selectBranch(branches);
  if (!branch)
    return <EmptyState bordered icon={<Building2 />} title="Önce bir şube ekle" description="Bu ekranı kullanmak için en az bir şubeye ihtiyacın var." />;
  return <DocumentsBoard key={branch.id} board={await getDocumentBoard(branch.id)} positions={positions} owner={isOwner(me.roles)} />;
}
