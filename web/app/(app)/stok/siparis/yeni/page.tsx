import { redirect } from "next/navigation";
import { getBranches, getStockBoard } from "@/lib/api-server";
import { selectBranch } from "@/lib/branch";
import { todayIso } from "@/lib/date";
import { Permission } from "@/lib/permissions";
import { requireAccess } from "@/lib/require-access";
import { toOrder } from "@/lib/stock";
import OrderEditor from "@/components/stock/OrderEditor";

export const metadata = { title: "Yeni sipariş | Shiftle" };

// ?tedarikci=<id> o firmayla açar; yoksa sipariş bekleyen ilk firma gelir.
export default async function NewOrderPage({ searchParams }: { searchParams: Promise<{ tedarikci?: string }> }) {
  const [branches, { tedarikci }] = await Promise.all([getBranches(), searchParams, requireAccess(Permission.Stock)]);
  const branch = await selectBranch(branches);
  if (!branch) redirect("/stok");
  const { items, suppliers } = await getStockBoard(branch.id);
  if (items.length === 0) redirect("/stok");
  if (suppliers.length === 0) redirect("/stok?bolum=tedarikciler");
  const first = suppliers.find((s) => s.id === tedarikci) ?? toOrder(items, suppliers).find((g) => g.supplier)?.supplier ?? suppliers[0];
  return <OrderEditor key={branch.id + first.id} order={null} items={items} suppliers={suppliers} branch={branch} firstSupplierId={first.id} today={todayIso()} />;
}
