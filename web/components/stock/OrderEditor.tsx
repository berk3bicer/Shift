"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Trash2, X } from "lucide-react";
import { ApiClientError, cancelStockOrder, saveStockOrder } from "@/lib/api-client";
import { cn } from "@/lib/cn";
import { formatNumber } from "@/lib/format";
import { STOCK_STATE } from "@/lib/status";
import { amount, inOrderUnit, needsOrder, nextDelivery, orderText, orderUnit, parseQuantity, quantityInput, toUnits } from "@/lib/stock";
import { useReveal } from "@/lib/use-reveal";
import { StockState, type BranchDto, type StockItemDto, type StockOrderDto, type SupplierDto } from "@/lib/types";
import { Alert, Badge, Button, Card, CardHeader, Field, IconButton, Input, PageHeader, Select, Textarea, useConfirm } from "@/components/ui";
import BackLink from "./BackLink";
import QuantityInput from "./QuantityInput";
import SendModal from "./SendModal";

// Kutunun birimi (koli ya da ürünün kendisi) satır kurulurken belirlenir, yazarken değişmez.
type Line = { item: StockItemDto; packed: Pick<StockItemDto, "unit" | "packName" | "packSize">; text: string };

function toLine(item: StockItemDto, quantity: number): Line {
  const packed = inOrderUnit(quantity, item);
  return { item, packed, text: quantity > 0 ? quantityInput(quantity / orderUnit(packed).size) : "" };
}

// Azalanlar üstte; miktarlar öneriyle dolu gelir.
const linesFor = (items: StockItemDto[], supplierId: string) =>
  items.filter((i) => i.supplierId === supplierId)
    .sort((a, b) => Number(needsOrder(b)) - Number(needsOrder(a)))
    .map((i) => toLine(i, needsOrder(i) ? i.suggested : 0));

/** Yeni sipariş ve taslak aynı ekrandır. */
export default function OrderEditor({ order, items, suppliers, branch, firstSupplierId, today }: {
  order: StockOrderDto | null;
  items: StockItemDto[];
  suppliers: SupplierDto[];
  branch: BranchDto;
  firstSupplierId: string;
  today: string;
}) {
  const router = useRouter();
  const [savedId, setSavedId] = useState(order?.id ?? null);
  const [supplierId, setSupplierId] = useState(order?.supplierId ?? firstSupplierId);
  const supplier = suppliers.find((s) => s.id === supplierId) ?? null;
  const [lines, setLines] = useState<Line[]>(() => {
    if (!order) return linesFor(items, firstSupplierId);
    const saved = order.lines.flatMap((l) => {
      const item = items.find((i) => i.id === l.itemId);
      return item ? [toLine(item, l.quantity)] : [];
    });
    const rest = linesFor(items, order.supplierId).filter((l) => !saved.some((s) => s.item.id === l.item.id)).map((l) => ({ ...l, text: "" }));
    return [...saved, ...rest];
  });
  const suggestedDay = (s: SupplierDto | null) => (s ? nextDelivery(s.deliveryDays, today) : null) ?? "";
  const [expectedOn, setExpectedOn] = useState(order ? (order.expectedOn ?? "") : suggestedDay(supplier));
  const [note, setNote] = useState(order?.note ?? "");
  const [busy, setBusy] = useState<"save" | "send" | "delete" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState<{ id: string; text: string } | null>(null);
  const banner = useReveal(error);
  const { confirm, confirmDialog } = useConfirm();

  const filled = lines.flatMap((l) => {
    const typed = parseQuantity(l.text);
    return typed === null || typed === 0 ? [] : [{ line: l, quantity: Number.isNaN(typed) ? NaN : toUnits(typed, l.packed) }];
  });
  const others = items.filter((i) => !lines.some((l) => l.item.id === i.id));

  function pickSupplier(id: string) {
    setSupplierId(id);
    setLines(linesFor(items, id));
    setExpectedOn(suggestedDay(suppliers.find((s) => s.id === id) ?? null));
  }

  async function save(): Promise<string | null> {
    if (filled.length === 0) {
      setError("En az bir ürünün miktarını yaz.");
      return null;
    }
    if (filled.some((f) => Number.isNaN(f.quantity))) {
      setError("Miktarları sayı olarak yaz. Örnek: 3 ya da 2,5.");
      return null;
    }
    setError(null);
    try {
      const id = await saveStockOrder({
        id: savedId, branchId: branch.id, supplierId, expectedOn: expectedOn || null, note: note.trim() || null,
        lines: filled.map((f) => ({ itemId: f.line.item.id, quantity: f.quantity })),
      });
      setSavedId(id);
      return id;
    } catch (e) {
      setError(e instanceof ApiClientError ? e.message : "Sipariş kaydedilemedi. Tekrar dene.");
      return null;
    }
  }

  async function saveDraft() {
    setBusy("save");
    if (await save()) {
      router.push("/stok?bolum=siparisler");
      router.refresh();
    } else setBusy(null);
  }

  async function send() {
    setBusy("send");
    const id = await save();
    setBusy(null);
    if (!id) return;
    const text = orderText({
      expectedOn: expectedOn || null,
      note: note.trim() || null,
      lines: filled.map(({ line: { item }, quantity }) => ({ name: item.name, quantity, unit: item.unit, packName: item.packName, packSize: item.packSize })),
    }, branch.name);
    setSending({ id, text });
  }

  async function remove() {
    if (!(await confirm({ title: "Taslak silinsin mi?", description: "Hazırladığın sipariş silinir.", confirmLabel: "Sil", tone: "danger" }))) return;
    setBusy("delete");
    try {
      await cancelStockOrder(savedId!);
      router.push("/stok?bolum=siparisler");
      router.refresh();
    } catch (e) {
      setError(e instanceof ApiClientError ? e.message : "Taslak silinemedi. Tekrar dene.");
      setBusy(null);
    }
  }

  return (
    <div className="max-w-4xl">
      {confirmDialog}
      {sending && (
        <SendModal
          draft
          orderId={sending.id}
          text={sending.text}
          supplier={supplier}
          onClose={() => {
            setSending(null);
            // Taslak kaydedildi: sayfa yenilenirse ikinci bir sipariş açılmasın.
            if (!order) router.replace(`/stok/siparis/${sending.id}`);
          }}
          onSent={() => {
            router.replace(`/stok/siparis/${sending.id}`);
            router.refresh();
          }}
        />
      )}
      <BackLink section="siparisler" />
      <PageHeader
        title={order ? `Taslak sipariş ${order.number}` : "Yeni sipariş"}
        description="Miktarlar hedefe tamamlayacak kadar önerildi, istediğin gibi değiştir."
        actions={order && <Button type="button" variant="danger-soft" leftIcon={<Trash2 />} loading={busy === "delete"} disabled={!!busy} onClick={remove}>Taslağı sil</Button>}
      />

      <div className="space-y-6">
        {error && <Alert ref={banner} tone="danger" onDismiss={() => setError(null)}>{error}</Alert>}

        <Card className="grid gap-4 p-5 sm:grid-cols-2">
          <Field label="Tedarikçi" htmlFor="order-supplier" hint={supplier?.note ?? undefined}>
            <Select id="order-supplier" value={supplierId} onChange={(e) => pickSupplier(e.target.value)}>
              {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </Select>
          </Field>
          <Field label="Beklenen gün" htmlFor="order-day" optional>
            <Input id="order-day" type="date" min={today} value={expectedOn} onChange={(e) => setExpectedOn(e.target.value)} />
          </Field>
        </Card>

        <Card className="overflow-hidden">
          <CardHeader divider title="Ürünler" description="Boş bıraktığın ürün siparişe girmez." />
          {lines.length === 0 ? (
            <p className="px-5 py-4 text-sm text-muted">Bu firmaya bağlı ürün yok. Aşağıdan ekleyebilirsin.</p>
          ) : (
            <ul className="divide-y divide-line">
              {lines.map((l) => (
                <OrderLine
                  key={l.item.id}
                  line={l}
                  onText={(text) => setLines((cur) => cur.map((x) => (x.item.id === l.item.id ? { ...x, text } : x)))}
                  onRemove={l.item.supplierId === supplierId ? null : () => setLines((cur) => cur.filter((x) => x.item.id !== l.item.id))}
                />
              ))}
            </ul>
          )}
          {others.length > 0 && (
            <div className="border-t border-line px-5 py-3.5">
              <Select
                aria-label="Başka ürün ekle"
                wrapperClassName="sm:w-72"
                value=""
                onChange={(e) => {
                  const item = items.find((i) => i.id === e.target.value);
                  if (item) setLines((cur) => [...cur, toLine(item, item.suggested)]);
                }}
              >
                <option value="">Başka ürün ekle</option>
                {others.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
              </Select>
            </div>
          )}
        </Card>

        <Field label="Siparişe not" htmlFor="order-note" optional hint="Firmaya giden metnin sonunda yazar. Kişisel bilgi yazma.">
          <Textarea id="order-note" rows={2} maxLength={300} className="min-h-16!" value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>

        <div className="tab-bar-above sticky bottom-(--bar) z-10 -mx-1 flex flex-wrap items-center justify-end gap-2 bg-canvas px-1 py-3">
          <p className="mr-auto text-sm tabular-nums text-muted max-sm:sr-only" aria-live="polite">{filled.length > 0 ? `${filled.length} ürün` : "Ürün seçilmedi"}</p>
          <Button type="button" size="lg" variant="secondary" className="max-sm:flex-1" loading={busy === "save"} disabled={!!busy || filled.length === 0} onClick={saveDraft}>Taslak kaydet</Button>
          <Button type="button" size="lg" className="max-sm:flex-1" loading={busy === "send"} disabled={!!busy || filled.length === 0} onClick={send}>Siparişi gönder</Button>
        </div>
      </div>
    </div>
  );
}

function OrderLine({ line: { item, packed, text }, onText, onRemove }: { line: Line; onText: (text: string) => void; onRemove: (() => void) | null }) {
  const unit = orderUnit(packed);
  const typed = parseQuantity(text);
  const state = STOCK_STATE[item.state];
  return (
    <li className="flex items-center gap-3 px-5 py-3.5">
      <label htmlFor={`order-${item.id}`} className="min-w-0 flex-1 text-sm">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="font-medium text-ink wrap-anywhere">{item.name}</span>
          {(item.state === StockState.Low || item.state === StockState.Out) && <Badge tone={state.tone}>{state.label}</Badge>}
          {item.reportedOut && <Badge tone="warning">Ekip bitti dedi</Badge>}
        </span>
        <span className="block text-[13px] tabular-nums text-muted">
          {[
            item.onHand === null ? "Sayılmadı" : `Elde ${amount(item.onHand, item.unit)}`,
            item.parLevel > 0 && `hedef ${formatNumber(item.parLevel)}`,
            item.onOrder > 0 && `yolda ${formatNumber(item.onOrder)}`,
          ].filter(Boolean).join(", ")}
        </span>
      </label>
      <span className="shrink-0">
        <QuantityInput id={`order-${item.id}`} className="w-36" unit={unit.name} value={text} onValue={onText} />
        <span className={cn("mt-1 block text-right text-xs tabular-nums text-muted", unit.size === 1 && "hidden")}>
          {typed && !Number.isNaN(typed) ? amount(toUnits(typed, packed), item.unit) : `1 ${unit.name} = ${amount(unit.size, item.unit)}`}
        </span>
      </span>
      {onRemove && <IconButton type="button" size="sm" label={`${item.name}: siparişten çıkar`} className="-mr-2" onClick={onRemove}><X /></IconButton>}
    </li>
  );
}
