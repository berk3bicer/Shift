import { redirect } from "next/navigation";
import { getBranches, getStockBoard } from "@/lib/api-server";
import { selectBranch } from "@/lib/branch";
import { Permission } from "@/lib/permissions";
import { requireAccess } from "@/lib/require-access";
import CountSheet from "@/components/stock/CountSheet";

export const metadata = { title: "Stok sayımı | Shiftle" };

export default async function StockCountPage() {
  const [branches] = await Promise.all([getBranches(), requireAccess(Permission.Stock)]);
  const branch = await selectBranch(branches);
  if (!branch) redirect("/stok");
  const { items } = await getStockBoard(branch.id);
  return <CountSheet key={branch.id} items={items} branch={branch} />;
}
