import { notFound, redirect } from "next/navigation";
import { ApiError, getBranches, getStockBoard, getStockOrder } from "@/lib/api-server";
import { selectBranch } from "@/lib/branch";
import { todayIso } from "@/lib/date";
import { Permission } from "@/lib/permissions";
import { requireAccess } from "@/lib/require-access";
import { StockOrderStatus } from "@/lib/types";
import OrderEditor from "@/components/stock/OrderEditor";
import OrderView from "@/components/stock/OrderView";

export const metadata = { title: "Sipariş | Shiftle" };

export default async function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  const [branches, { id }] = await Promise.all([getBranches(), params, requireAccess(Permission.Stock)]);
  const branch = await selectBranch(branches);
  if (!branch) redirect("/stok");
  const [board, order] = await Promise.all([
    getStockBoard(branch.id),
    getStockOrder(id).catch((e) => {
      if (e instanceof ApiError && (e.status === 400 || e.status === 403 || e.status === 404)) notFound();
      throw e;
    }),
  ]);
  // Sipariş şubesine aittir: başka şube seçiliyken açılırsa o şubenin listesine dönülür.
  const mine = board.orders.some((o) => o.id === order.id) || board.suppliers.some((s) => s.id === order.supplierId);
  if (!mine) redirect("/stok?bolum=siparisler");

  return order.status === StockOrderStatus.Draft
    ? <OrderEditor key={order.id} order={order} items={board.items} suppliers={board.suppliers} branch={branch} firstSupplierId={order.supplierId} today={todayIso()} />
    : <OrderView key={order.id} order={order} supplier={board.suppliers.find((s) => s.id === order.supplierId) ?? null} branchName={branch.name} today={todayIso()} />;
}
