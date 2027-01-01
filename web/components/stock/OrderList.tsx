import Link from "next/link";
import { ChevronRight, Truck } from "lucide-react";
import { formatInstantDate } from "@/lib/date";
import { STOCK_ORDER_STATUS } from "@/lib/status";
import { expectedText, isWaiting } from "@/lib/stock";
import { StockOrderStatus, type StockOrderDto } from "@/lib/types";
import { Badge, ButtonLink, Card, CardHeader, EmptyState } from "@/components/ui";

export default function OrderList({ orders, today, ready }: { orders: StockOrderDto[]; today: string; ready: boolean }) {
  if (orders.length === 0)
    return (
      <EmptyState
        bordered
        icon={<Truck />}
        title="Henüz sipariş yok"
        description={ready ? "Azalan ürünlerden sipariş hazırla, metnini firmaya gönder, mal gelince stoğa ekle." : "Sipariş hazırlamak için önce ürünlerini ve aldığın firmaları ekle."}
        action={ready && <ButtonLink href="/stok/siparis/yeni">Yeni sipariş</ButtonLink>}
      />
    );

  const groups = [
    { title: "Yolda", rows: orders.filter(isWaiting).sort((a, b) => (a.expectedOn ?? "9999").localeCompare(b.expectedOn ?? "9999")) },
    { title: "Taslaklar", rows: orders.filter((o) => o.status === StockOrderStatus.Draft) },
    { title: "Kapananlar", rows: orders.filter((o) => o.closedAt !== null) },
  ].filter((g) => g.rows.length > 0);

  return groups.map((g) => (
    <Card key={g.title} className="overflow-hidden">
      <CardHeader divider title={g.title} />
      <ul className="divide-y divide-line">
        {g.rows.map((o) => <OrderRow key={o.id} order={o} today={today} />)}
      </ul>
    </Card>
  ));
}

function OrderRow({ order, today }: { order: StockOrderDto; today: string }) {
  const expected = isWaiting(order) ? expectedText(order.expectedOn, today) : null;
  const status = STOCK_ORDER_STATUS[order.status];
  const when = order.closedAt ? formatInstantDate(order.closedAt) : order.sentAt ? `${formatInstantDate(order.sentAt)} gönderildi` : `${formatInstantDate(order.createdAt)} hazırlandı`;
  return (
    <li>
      <Link href={`/stok/siparis/${order.id}`} className="group flex items-center gap-3 px-5 py-3.5 transition-colors hover:bg-subtle/60">
        <span className="min-w-0 flex-1 text-sm">
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="font-medium text-ink">{order.supplierName}</span>
            {order.status !== StockOrderStatus.Sent && order.status !== StockOrderStatus.Draft && <Badge tone={status.tone}>{status.label}</Badge>}
            {expected?.late && <Badge tone="warning">{expected.text}</Badge>}
          </span>
          <span className="block truncate text-muted">{order.lines.map((l) => l.name).join(", ")}</span>
          <span className="block text-[13px] tabular-nums text-muted">
            Sipariş {order.number}, {expected && !expected.late ? expected.text.replace(/^[BY]/, (c) => c.toLowerCase()) : when}
          </span>
        </span>
        <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-faint transition-transform group-hover:translate-x-0.5" />
      </Link>
    </li>
  );
}
