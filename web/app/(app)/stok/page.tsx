import { Building2 } from "lucide-react";
import { getBranches, getStockBoard } from "@/lib/api-server";
import { selectBranch } from "@/lib/branch";
import { todayIso } from "@/lib/date";
import { Permission } from "@/lib/permissions";
import { requireAccess } from "@/lib/require-access";
import { EmptyState } from "@/components/ui";
import StockBoard from "@/components/stock/StockBoard";

export const metadata = { title: "Stok ve Sipariş | Shiftle" };

export default async function StockPage() {
  const [branches] = await Promise.all([getBranches(), requireAccess(Permission.Stock)]);
  const branch = await selectBranch(branches);
  if (!branch)
    return <EmptyState bordered icon={<Building2 />} title="Önce bir şube ekle" description="Bu ekranı kullanmak için en az bir şubeye ihtiyacın var." />;

  return <StockBoard key={branch.id} board={await getStockBoard(branch.id)} branch={branch} branches={branches} today={todayIso()} />;
}
