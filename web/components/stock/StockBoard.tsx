"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ClipboardList, Copy, ListPlus, Package, Plus, Search } from "lucide-react";
import { cn } from "@/lib/cn";
import { formatDayLong } from "@/lib/date";
import { formatNumber } from "@/lib/format";
import { STOCK_STATE } from "@/lib/status";
import { amount, byGroup, isWaiting, needsOrder, nextDelivery, packed, toOrder } from "@/lib/stock";
import { useReveal } from "@/lib/use-reveal";
import { StockState, type BranchDto, type StockBoardDto, type StockItemDto } from "@/lib/types";
import { fold } from "@/components/shell/search";
import { ActionMenu, Alert, Badge, Button, ButtonLink, Card, CardHeader, EmptyState, Input, PageHeader, SegmentedControl } from "@/components/ui";
import CopyModal from "./CopyModal";
import ItemForm from "./ItemForm";
import ItemListForm from "./ItemListForm";
import ItemModal from "./ItemModal";
import OrderList from "./OrderList";
import StockLevel from "./StockLevel";
import SupplierList from "./SupplierList";

type Section = "stok" | "siparisler" | "tedarikciler";
type Show = "all" | "low" | "unknown";
type Open = { kind: "add" | "list" | "copy" | "supplier" } | { kind: "item" | "edit"; id: string } | null;

export default function StockBoard({ board, branch, branches, today }: {
  board: StockBoardDto;
  branch: BranchDto;
  branches: BranchDto[];
  today: string;
}) {
  const router = useRouter();
  const asked = useSearchParams().get("bolum");
  const section: Section = asked === "siparisler" || asked === "tedarikciler" ? asked : "stok";
  // Sekme geçmişe yazılmaz: geri tuşu sayfadan çıkarır.
  const go = (next: Section) => window.history.replaceState(null, "", `?bolum=${next}`);

  const [open, setOpen] = useState<Open>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [show, setShow] = useState<Show>("all");
  const banner = useReveal(message);

  const { items, suppliers, orders } = board;
  const others = branches.filter((b) => b.id !== branch.id);
  const due = toOrder(items, suppliers);
  const low = items.filter(needsOrder).length;
  const unknown = items.filter((i) => i.state === StockState.Unknown).length;
  const key = fold(query.trim());
  const shown = items.filter((i) =>
    (show === "all" || (show === "low" ? needsOrder(i) : i.state === StockState.Unknown)) && (!key || fold(i.name).includes(key)));
  const selected = open && "id" in open ? items.find((i) => i.id === open.id) : undefined;
  const supplierOf = (i: StockItemDto) => suppliers.find((s) => s.id === i.supplierId) ?? null;

  const done = (text: string) => {
    setOpen(null);
    setMessage(text);
    router.refresh();
  };

  const listButton = <Button type="button" leftIcon={<ListPlus />} onClick={() => setOpen({ kind: "list" })}>Listeden ekle</Button>;
  const copyItem = others.length > 0 ? [{ label: "Başka şubeden al", icon: <Copy />, onSelect: () => setOpen({ kind: "copy" }) }] : [];

  return (
    <div>
      {open?.kind === "add" && <ItemForm editing={null} branchId={branch.id} items={items} suppliers={suppliers} onClose={() => setOpen(null)} onSaved={(n) => done(`${n} eklendi.`)} />}
      {open?.kind === "edit" && selected && <ItemForm editing={selected} branchId={branch.id} items={items} suppliers={suppliers} onClose={() => setOpen(null)} onSaved={(n) => done(`${n} güncellendi.`)} />}
      {open?.kind === "item" && selected && (
        <ItemModal key={selected.id} item={selected} branchId={branch.id} supplier={supplierOf(selected)} onClose={() => setOpen(null)} onEdit={() => setOpen({ kind: "edit", id: selected.id })} onChanged={done} />
      )}
      {open?.kind === "list" && (
        <ItemListForm branchId={branch.id} items={items} suppliers={suppliers} onClose={() => setOpen(null)}
          onSaved={(added, skipped) => done(`${added === 0 ? "Yeni ürün eklenmedi" : `${added} ürün eklendi`}${skipped > 0 ? `, ${skipped} tanesi zaten listedeydi` : ""}.`)} />
      )}
      {open?.kind === "copy" && (
        <CopyModal branch={branch} others={others} onClose={() => setOpen(null)}
          onSaved={(added) => done(added > 0 ? `${added} ürün eklendi. Eldeki miktarları sayımla yaz.` : "Eklenecek yeni ürün yoktu.")} />
      )}

      <PageHeader
        title="Stok ve Sipariş"
        description="Eldekini say, azalanı gör, siparişi hazırla."
        actions={
          section === "siparisler" ? orders.length > 0 && items.length > 0 && suppliers.length > 0 && <ButtonLink href="/stok/siparis/yeni" leftIcon={<Plus />}>Yeni sipariş</ButtonLink>
          : section === "tedarikciler" ? suppliers.length > 0 && <Button type="button" leftIcon={<Plus />} onClick={() => setOpen({ kind: "supplier" })}>Tedarikçi ekle</Button>
          : items.length > 0 && (
            <>
              <ActionMenu label="Stok işlemleri" items={[{ label: "Listeden ekle", icon: <ListPlus />, onSelect: () => setOpen({ kind: "list" }) }, ...copyItem]} />
              <Button type="button" variant="secondary" leftIcon={<Plus />} onClick={() => setOpen({ kind: "add" })}>Ürün ekle</Button>
              <ButtonLink href="/stok/sayim" leftIcon={<ClipboardList />}>Stok say</ButtonLink>
            </>
          )
        }
      >
        <SegmentedControl<Section>
          label="Bölüm"
          value={section}
          onChange={(next) => { setMessage(null); go(next); }}
          options={[
            { value: "stok", label: "Stok" },
            { value: "siparisler", label: "Siparişler", count: orders.filter(isWaiting).length },
            { value: "tedarikciler", label: "Tedarikçiler" },
          ]}
        />
      </PageHeader>

      <div className="space-y-6">
        {message && <Alert ref={banner} tone="success" onDismiss={() => setMessage(null)}>{message}</Alert>}

        {section === "siparisler" ? (
          <OrderList orders={orders} today={today} ready={items.length > 0 && suppliers.length > 0} />
        ) : section === "tedarikciler" ? (
          <SupplierList
            suppliers={suppliers}
            items={items}
            branchId={branch.id}
            adding={open?.kind === "supplier"}
            onAdd={() => setOpen({ kind: "supplier" })}
            onClose={() => setOpen(null)}
            onSaved={done}
          />
        ) : items.length === 0 ? (
          <EmptyState
            bordered
            icon={<Package />}
            title="Stok listen boş"
            description="Takip etmek istediğin ürünleri yaz. En çok biten on ürünle başlamak yeter."
            action={
              <div className="flex flex-wrap justify-center gap-2">
                {listButton}
                <Button type="button" variant="secondary" onClick={() => setOpen({ kind: "add" })}>Tek ürün ekle</Button>
                {others.length > 0 && <Button type="button" variant="secondary" onClick={() => setOpen({ kind: "copy" })}>Başka şubeden al</Button>}
              </div>
            }
          />
        ) : (
          <>
            {due.length > 0 && (
              <Card className="overflow-hidden">
                <CardHeader divider title="Sipariş zamanı" description="Azalan ve biten ürünler, aldığın firmaya göre." />
                <ul className="divide-y divide-line">
                  {due.map(({ supplier, items: list }) => {
                    const next = supplier && nextDelivery(supplier.deliveryDays, today);
                    return (
                      <li key={supplier?.id ?? "none"} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 px-5 py-3.5">
                        <div className="min-w-0 flex-1 basis-56 text-sm">
                          <p className="font-medium text-ink">{supplier?.name ?? "Tedarikçisi seçilmemiş"}</p>
                          <p className="text-muted wrap-anywhere">{list.map((i) => i.name).join(", ")}</p>
                          {next && <p className="mt-0.5 text-[13px] text-muted">Sıradaki teslimat {formatDayLong(next)}</p>}
                        </div>
                        {supplier
                          ? <ButtonLink href={`/stok/siparis/yeni?tedarikci=${supplier.id}`} variant="secondary" size="sm" aria-label={`${supplier.name}: sipariş hazırla`}>Sipariş hazırla</ButtonLink>
                          : <p className="text-[13px] text-muted">Ürüne dokunup firmasını seç.</p>}
                      </li>
                    );
                  })}
                </ul>
              </Card>
            )}

            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div className="relative sm:w-72">
                <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 z-10 size-4 -translate-y-1/2 text-faint" />
                <Input type="search" aria-label="Ürün ara" placeholder="Ürün ara" maxLength={80} className="pl-9!" value={query} onChange={(e) => setQuery(e.target.value)} />
              </div>
              <SegmentedControl<Show>
                label="Ürün süzgeci"
                value={show}
                onChange={setShow}
                options={[{ value: "all", label: "Hepsi" }, { value: "low", label: "Azalan", count: low }, { value: "unknown", label: "Sayılmayan", count: unknown }]}
              />
            </div>

            {shown.length === 0 ? (
              <EmptyState bordered compact icon={<Package />} title={key ? "Bu adla ürün yok" : show === "low" ? "Azalan ürün yok" : "Sayılmayan ürün yok"} />
            ) : (
              <Card className="overflow-hidden">
                {byGroup(shown).map((g) => (
                  <section key={g.name} aria-label={g.name} className="not-first:border-t not-first:border-line">
                    <h2 className="bg-subtle px-5 py-2 text-[13px] font-medium text-ink-soft">{g.name}</h2>
                    <ul className="divide-y divide-line">
                      {g.items.map((i) => <Row key={i.id} item={i} supplier={supplierOf(i)?.name ?? null} onOpen={() => setOpen({ kind: "item", id: i.id })} />)}
                    </ul>
                  </section>
                ))}
              </Card>
            )}
          </>
        )}
      </div>
    </div>
  );
}

function Row({ item, supplier, onOpen }: { item: StockItemDto; supplier: string | null; onOpen: () => void }) {
  const state = STOCK_STATE[item.state];
  const calm = item.state === StockState.Ok || item.state === StockState.Unknown;
  return (
    <li>
      <button
        type="button"
        onClick={onOpen}
        className="grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 px-5 py-3.5 text-left transition-colors hover:bg-subtle/60 md:grid-cols-[minmax(0,1fr)_6.5rem_6rem_9.5rem] xl:grid-cols-[minmax(0,1fr)_10rem_8rem_11rem]"
      >
        <span className="min-w-0">
          <span className="block text-sm font-medium text-ink wrap-anywhere">{item.name}</span>
          {supplier && <span className="block truncate text-[13px] text-muted">{supplier}</span>}
        </span>
        <StockLevel item={item} className="max-md:order-3 max-md:col-span-2 max-md:empty:hidden" />
        <span className="text-right tabular-nums">
          <span className={cn("block text-sm", item.onHand === null ? "text-muted" : "font-medium text-ink")}>{item.onHand === null ? "Sayılmadı" : amount(item.onHand, item.unit)}</span>
          {item.parLevel > 0 && <span className="block text-[13px] text-muted">hedef {formatNumber(item.parLevel)}</span>}
        </span>
        <span className={cn("flex flex-wrap items-center gap-1.5 max-md:order-4 max-md:col-span-2 md:justify-end", calm && !item.reportedOut && item.onOrder === 0 && "max-md:hidden")}>
          {!calm && <Badge tone={state.tone}>{state.label}</Badge>}
          {item.reportedOut && <Badge tone="warning">Ekip bitti dedi</Badge>}
          {item.onOrder > 0 && <Badge quiet tone="info">{packed(item.onOrder, item)} yolda</Badge>}
        </span>
      </button>
    </li>
  );
}
