"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { PackageCheck, Send } from "lucide-react";
import { ApiClientError, cancelStockOrder, receiveStockOrder } from "@/lib/api-client";
import { formatDayLong, formatInstant } from "@/lib/date";
import { STOCK_ORDER_STATUS } from "@/lib/status";
import { amount, expectedText, inOrderUnit, isWaiting, leftOf, orderText, orderUnit, packed, parseQuantity, quantityInput, toUnits } from "@/lib/stock";
import { useReveal } from "@/lib/use-reveal";
import { StockOrderStatus, type StockOrderDto, type StockOrderLineDto, type SupplierDto } from "@/lib/types";
import { Alert, Badge, Button, Card, CardHeader, Checkbox, PageHeader, useConfirm } from "@/components/ui";
import BackLink from "./BackLink";
import QuantityInput from "./QuantityInput";
import SendModal from "./SendModal";

/** Gönderilmiş ya da kapanmış sipariş: gelen mal burada stoğa işlenir. */
export default function OrderView({ order, supplier, branchName, today }: {
  order: StockOrderDto;
  supplier: SupplierDto | null;
  branchName: string;
  today: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [showText, setShowText] = useState(false);
  const banner = useReveal(error ?? message);
  const { confirm, confirmDialog } = useConfirm();
  const waiting = isWaiting(order);
  const expected = waiting ? expectedText(order.expectedOn, today) : null;
  const status = STOCK_ORDER_STATUS[order.status];

  async function run(work: () => Promise<string>, fallback: string) {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      setMessage(await work());
    } catch (e) {
      setError(e instanceof ApiClientError ? e.message : fallback);
    } finally {
      setBusy(false);
      router.refresh();
    }
  }

  const receive = (lines: { lineId: string; quantity: number }[], close: boolean) => run(async () => {
    const r = await receiveStockOrder({ id: order.id, seen: order.receipts, lines, close });
    return [
      lines.length > 0 ? "Gelenler stoğa eklendi." : "Sipariş kapandı.",
      lines.length > 0 && r.status === StockOrderStatus.Received && "Sipariş kapandı.",
      r.status === StockOrderStatus.Partial && "Kalanı gelince buradan işlersin.",
      r.resolvedNotes > 0 && `Vardiya defterindeki ${r.resolvedNotes} biten ürün notu da kapandı.`,
    ].filter(Boolean).join(" ");
  }, "Gelen mal işlenemedi. Tekrar dene.");

  async function cancel() {
    const ok = await confirm({
      title: "Sipariş iptal edilsin mi?",
      description: "Ürünler artık yolda görünmez. Firmaya haberi sen verirsin.",
      confirmLabel: "Siparişi iptal et",
      tone: "danger",
    });
    if (ok) await run(async () => { await cancelStockOrder(order.id); return "Sipariş iptal edildi."; }, "Sipariş iptal edilemedi. Tekrar dene.");
  }

  const facts = [
    order.sentAt && `${formatInstant(order.sentAt)} gönderildi`,
    order.createdBy && `hazırlayan ${order.createdBy}`,
    order.closedAt && `${formatInstant(order.closedAt)} kapandı`,
  ].filter(Boolean).join(", ");

  return (
    <div className="max-w-4xl">
      {confirmDialog}
      {showText && <SendModal draft={false} orderId={order.id} text={orderText(order, branchName)} supplier={supplier} onClose={() => setShowText(false)} onSent={() => {}} />}
      <BackLink section="siparisler" />
      <PageHeader
        title={<span className="flex flex-wrap items-center gap-x-3 gap-y-1">{order.supplierName} <Badge tone={status.tone}>{status.label}</Badge></span>}
        description={`Sipariş ${order.number}${facts && `, ${facts}`}`}
        keepDescription
        actions={waiting && <Button type="button" variant="secondary" leftIcon={<Send />} onClick={() => setShowText(true)}>Sipariş metni</Button>}
      />

      <div className="space-y-6">
        {error && <Alert ref={banner} tone="danger" onDismiss={() => setError(null)}>{error}</Alert>}
        {message && <Alert ref={banner} tone="success" onDismiss={() => setMessage(null)}>{message}</Alert>}
        {expected && <p className="text-sm text-ink-soft">{expected.late ? <Badge tone="warning">{expected.text}</Badge> : expected.text}{expected.late && <span className="ml-2">{formatDayLong(order.expectedOn!)} günü gelecekti.</span>}</p>}
        {order.note && <p className="whitespace-pre-line rounded-lg bg-subtle px-4 py-3 text-sm text-ink wrap-anywhere">{order.note}</p>}

        {waiting ? (
          <Receive key={order.receipts} order={order} busy={busy} onReceive={receive} onCancel={order.status === StockOrderStatus.Sent ? cancel : null} />
        ) : (
          <Card className="overflow-hidden">
            <CardHeader divider title="Ürünler" />
            <ul className="divide-y divide-line">
              {order.lines.map((l) => (
                <li key={l.id} className="flex items-baseline justify-between gap-4 px-5 py-3.5 text-sm">
                  <span className="min-w-0 font-medium text-ink wrap-anywhere">{l.name}</span>
                  <span className="shrink-0 text-right tabular-nums text-ink">
                    {packed(l.quantity, l)}
                    {order.status === StockOrderStatus.Received && l.received !== l.quantity && <span className="block text-[13px] text-warning-ink">{l.received === 0 ? "gelmedi" : `${amount(l.received, l.unit)} geldi`}</span>}
                  </span>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </div>
    </div>
  );
}

// Kutular gelmesi beklenen miktarla dolu açılır: eksiksiz gelen malda tek düğme yeter.
function Receive({ order, busy, onReceive, onCancel }: {
  order: StockOrderDto;
  busy: boolean;
  onReceive: (lines: { lineId: string; quantity: number }[], close: boolean) => void;
  onCancel: (() => void) | null;
}) {
  const [texts, setTexts] = useState<Record<string, string>>(() =>
    Object.fromEntries(order.lines.map((l) => {
      const left = leftOf(l);
      return [l.id, left > 0 ? quantityInput(left / orderUnit(inOrderUnit(left, l)).size) : ""];
    })));
  const [close, setClose] = useState(false);
  const [bad, setBad] = useState(false);
  const banner = useReveal(bad);

  // Kutunun birimi kalan miktara göre seçilir; kalan tam koli değilse ürünün kendi birimi.
  const unitOf = (l: StockOrderLineDto) => inOrderUnit(leftOf(l), l);
  const typed = order.lines.map((l) => {
    const n = parseQuantity(texts[l.id]);
    return { line: l, quantity: n === null ? 0 : Number.isNaN(n) ? NaN : toUnits(n, unitOf(l)) };
  });
  const lines = typed.filter((t) => t.quantity > 0).map((t) => ({ lineId: t.line.id, quantity: t.quantity }));
  const short = typed.some((t) => t.quantity < leftOf(t.line));

  function submit(e: FormEvent) {
    e.preventDefault();
    const wrong = typed.some((t) => Number.isNaN(t.quantity));
    setBad(wrong);
    if (!wrong) onReceive(lines, close && short);
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      {bad && <Alert ref={banner} tone="danger">Miktarları sayı olarak yaz. Örnek: 3 ya da 2,5.</Alert>}
      <Card className="overflow-hidden">
        <CardHeader divider title="Gelen ürünler" description="Mal gelince miktarları kontrol et, eksik geleni düzelt." />
        <ul className="divide-y divide-line">
          {order.lines.map((l) => {
            const unit = orderUnit(unitOf(l));
            return (
              <li key={l.id} className="flex items-center gap-4 px-5 py-3.5">
                <label htmlFor={`receive-${l.id}`} className="min-w-0 flex-1 text-sm">
                  <span className="block font-medium text-ink wrap-anywhere">{l.name}</span>
                  <span className="block text-[13px] tabular-nums text-muted">
                    Sipariş {packed(l.quantity, l)}{l.received > 0 && `, gelen ${amount(l.received, l.unit)}`}
                  </span>
                </label>
                {leftOf(l) > 0
                  ? <QuantityInput id={`receive-${l.id}`} className="w-36 shrink-0" unit={unit.name} value={texts[l.id]} onValue={(t) => setTexts((cur) => ({ ...cur, [l.id]: t }))} />
                  : <Badge quiet tone="success">Tamamı geldi</Badge>}
              </li>
            );
          })}
        </ul>
        {short && (
          <label className="flex min-h-10 cursor-pointer items-start gap-2.5 border-t border-line px-5 py-3.5 text-sm text-ink">
            <Checkbox className="mt-0.5" checked={close} onChange={(e) => setClose(e.target.checked)} />
            <span>
              Kalanı gelmeyecek, siparişi kapat
              <span className="block text-[13px] text-muted">İşaretlemezsen eksik kalan yolda görünmeye devam eder.</span>
            </span>
          </label>
        )}
      </Card>
      <div className="tab-bar-above sticky bottom-(--bar) z-10 -mx-1 flex flex-wrap items-center justify-end gap-2 bg-canvas px-1 py-3">
        {onCancel && <Button type="button" size="lg" variant="danger-soft" className="mr-auto" disabled={busy} onClick={onCancel}>İptal et</Button>}
        <Button type="submit" size="lg" leftIcon={<PackageCheck />} loading={busy} disabled={lines.length === 0 && !bad && !typed.some((t) => Number.isNaN(t.quantity)) && !(close && short)}>
          {lines.length === 0 && close ? "Siparişi kapat" : "Gelenleri stoğa ekle"}
        </Button>
      </div>
    </form>
  );
}
