"use client";

import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { ClipboardList, Pencil, Trash2 } from "lucide-react";
import { ApiClientError, countStock, deleteStockItem, fetchStockHistory, wasteStock } from "@/lib/api-client";
import { formatInstant } from "@/lib/date";
import { formatNumber } from "@/lib/format";
import { STOCK_STATE } from "@/lib/status";
import { amount, packed, parseQuantity } from "@/lib/stock";
import { StockMovementKind, StockState, type StockItemDto, type StockMovementDto, type SupplierDto } from "@/lib/types";
import { Alert, Badge, Button, Field, Input, Modal, ModalBody, ModalFooter, Spinner, useConfirm } from "@/components/ui";
import QuantityInput from "./QuantityInput";
import StockLevel from "./StockLevel";

const KIND: Record<number, string> = {
  [StockMovementKind.Count]: "Sayım",
  [StockMovementKind.Received]: "Mal geldi",
  [StockMovementKind.Waste]: "Fire",
};

/** Ürünün durumu, son hareketleri ve o anda yapılabilecek iki iş: say, fire yaz. */
export default function ItemModal({ item, branchId, supplier, onClose, onEdit, onChanged }: {
  item: StockItemDto;
  branchId: string;
  supplier: SupplierDto | null;
  onClose: () => void;
  onEdit: () => void;
  onChanged: (message: string) => void;
}) {
  const [history, setHistory] = useState<StockMovementDto[] | null>(null);
  const [historyFailed, setHistoryFailed] = useState(false);
  const [action, setAction] = useState<"count" | "waste" | null>(null);
  const [quantity, setQuantity] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { confirm, confirmDialog } = useConfirm();

  useEffect(() => {
    let gone = false;
    fetchStockHistory(item.id).then((h) => !gone && setHistory(h), () => !gone && setHistoryFailed(true));
    return () => { gone = true; };
  }, [item.id]);

  async function run(work: () => Promise<unknown>, message: string) {
    setSaving(true);
    setError(null);
    try {
      await work();
      onChanged(message);
    } catch (e) {
      setError(e instanceof ApiClientError ? e.message : "Kaydedilemedi. Tekrar dene.");
      setSaving(false);
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    const n = parseQuantity(quantity);
    if (n === null || Number.isNaN(n)) return setError("Miktarı sayı olarak yaz. Örnek: 12 ya da 2,5.");
    if (action === "count") void run(() => countStock(branchId, [{ itemId: item.id, quantity: n }]), `${item.name}: ${amount(n, item.unit)} olarak sayıldı.`);
    else void run(() => wasteStock(item.id, n, note.trim() || null), `${item.name}: ${amount(n, item.unit)} fire yazıldı.`);
  }

  async function remove() {
    const ok = await confirm({
      title: `${item.name} silinsin mi?`,
      description: "Ürün listeden kalkar. Eski siparişlerde adı görünmeye devam eder.",
      confirmLabel: "Sil",
      tone: "danger",
    });
    if (ok) await run(() => deleteStockItem(item.id), `${item.name} silindi.`);
  }

  const open = (next: "count" | "waste") => {
    setAction(next);
    setQuantity("");
    setNote("");
    setError(null);
  };

  const state = STOCK_STATE[item.state];
  const facts: [string, ReactNode][] = [
    ["Uyarı sınırı", item.minLevel > 0 ? amount(item.minLevel, item.unit) : "Yazılmadı"],
    ["Hedef", item.parLevel > 0 ? amount(item.parLevel, item.unit) : "Yazılmadı"],
    ["Yolda", item.onOrder > 0 ? packed(item.onOrder, item) : "Yok"],
    ["Tedarikçi", supplier?.name ?? "Seçilmedi"],
    ["Son sayım", item.countedAt ? `${formatInstant(item.countedAt)}${item.countedBy ? `, ${item.countedBy}` : ""}` : "Hiç sayılmadı"],
  ];

  return (
    <>
      {confirmDialog}
      <Modal title={item.name} description={item.group ?? undefined} size="lg" dismissible={!saving} onClose={onClose}>
        <ModalBody>
          {error && <Alert tone="danger">{error}</Alert>}
          <div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <p className="text-display tabular-nums text-ink">{item.onHand === null ? "Sayılmadı" : amount(item.onHand, item.unit)}</p>
              {item.state !== StockState.Unknown && <Badge tone={state.tone}>{state.label}</Badge>}
              {item.reportedOut && <Badge tone="warning">Ekip bitti dedi</Badge>}
            </div>
            <StockLevel item={item} className="mt-3" />
          </div>

          <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
            {facts.map(([label, value]) => (
              <div key={label} className="flex items-baseline justify-between gap-3 sm:block">
                <dt className="text-[13px] text-muted">{label}</dt>
                <dd className="text-right tabular-nums text-ink wrap-anywhere sm:text-left">{value}</dd>
              </div>
            ))}
          </dl>

          {action ? (
            <form onSubmit={submit} className="space-y-4 rounded-lg bg-subtle p-4">
              <Field
                label={action === "count" ? "Şu an elde kaç var" : "Ne kadarı atıldı"}
                htmlFor="stock-quantity"
                hint={action === "waste" ? "Dökülen, bozulan ya da tarihi geçen miktar. Stoktan düşer." : undefined}
              >
                <QuantityInput id="stock-quantity" key={action} autoFocus unit={item.unit} value={quantity} onValue={setQuantity} />
              </Field>
              {action === "waste" && (
                <Field label="Neden" htmlFor="stock-waste-note" optional hint="Örnek: tarihi geçti. Kişi adı yazma.">
                  <Input id="stock-waste-note" maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} />
                </Field>
              )}
              <div className="flex justify-end gap-2">
                <Button type="button" variant="secondary" disabled={saving} onClick={() => setAction(null)}>Vazgeç</Button>
                <Button type="submit" loading={saving}>{action === "count" ? "Sayımı yaz" : "Fireyi yaz"}</Button>
              </div>
            </form>
          ) : (
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="secondary" leftIcon={<ClipboardList />} onClick={() => open("count")}>Eldekini yaz</Button>
              {!!item.onHand && <Button type="button" variant="secondary" leftIcon={<Trash2 />} onClick={() => open("waste")}>Fire yaz</Button>}
            </div>
          )}

          <section aria-labelledby="stock-history">
            <h3 id="stock-history" className="border-t border-line pt-4 text-[13px] font-medium text-ink-soft">Son hareketler</h3>
            {historyFailed ? (
              <p className="mt-2 text-sm text-muted">Hareketler okunamadı. Pencereyi kapatıp yeniden aç.</p>
            ) : history === null ? (
              <div className="mt-3 flex justify-center"><Spinner /></div>
            ) : history.length === 0 ? (
              <p className="mt-2 text-sm text-muted">Henüz sayım ya da teslimat yok.</p>
            ) : (
              <ul className="divide-y divide-line">
                {history.map((m) => (
                  <li key={m.id} className="flex items-baseline justify-between gap-4 py-2.5 text-sm">
                    <span className="min-w-0">
                      <span className="text-ink">{KIND[m.kind]}{m.orderNumber !== null && `, sipariş ${m.orderNumber}`}</span>
                      <span className="block text-[13px] text-muted wrap-anywhere">{[formatInstant(m.at), m.by, m.note].filter(Boolean).join(", ")}</span>
                    </span>
                    <span className="shrink-0 text-right tabular-nums">
                      <span className="block text-ink">{m.delta > 0 ? "+" : ""}{formatNumber(m.delta)}</span>
                      <span className="block text-[13px] text-muted">elde {amount(m.after, item.unit)}</span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </ModalBody>
        <ModalFooter>
          <Button type="button" variant="danger-soft" className="sm:mr-auto" disabled={saving} onClick={remove}>Ürünü sil</Button>
          <Button type="button" variant="secondary" leftIcon={<Pencil />} disabled={saving} onClick={onEdit}>Düzenle</Button>
        </ModalFooter>
      </Modal>
    </>
  );
}
