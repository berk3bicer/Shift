"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, HandCoins, Trash2, Undo2 } from "lucide-react";
import { ApiClientError, deleteTips, markTipsPaid } from "@/lib/api-client";
import { cn } from "@/lib/cn";
import { formatDayRange, formatInstant } from "@/lib/date";
import { formatHours, formatMoney, formatNumber } from "@/lib/format";
import type { TipBoardDto, TipPoolDto } from "@/lib/types";
import {
  Alert, Badge, Button, Card, CardHeader, EmptyState, IconButton, PageHeader, SegmentedControl, Select, Table, TBody, TD, TH, THead, TR, useConfirm,
} from "@/components/ui";
import DistributeModal from "./DistributeModal";
import TipPoints from "./TipPoints";

type View = "pools" | "points";

const title = (p: TipPoolDto) => `${formatDayRange(p.from, p.to)} ${p.to.slice(0, 4)}`;

// Bahşiş: tek havuz, saat × puan. Dağıtımlar solda, seçilenin payları sağda.
export default function TipsBoard({ board, branchId, meId, owner, today }: {
  board: TipBoardDto; branchId: string; meId: string; owner: boolean; today: string;
}) {
  const router = useRouter();
  const [view, setView] = useState<View>("pools");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [distributing, setDistributing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { confirm, confirmDialog } = useConfirm();
  const { pools, positions } = board;
  const selected = pools.find((p) => p.id === selectedId) ?? pools[0];

  async function run(action: () => Promise<void>, fallback: string) {
    setBusy(true);
    setError(null);
    try {
      await action();
      router.refresh();
    } catch (e) {
      setError(e instanceof ApiClientError ? e.message : fallback);
    } finally {
      setBusy(false);
    }
  }

  async function pay(p: TipPoolDto) {
    if (!(await confirm({
      title: "Bahşiş ödendi mi?",
      description: `${formatMoney(p.amount)} dağıtıldı olarak kaydedilir; bundan sonra silinemez. Uygulama para göndermez.`,
      confirmLabel: "Ödendi",
    }))) return;
    await run(() => markTipsPaid(p.id, true), "Kaydedilemedi. Tekrar dene.");
  }

  async function remove(p: TipPoolDto) {
    if (!(await confirm({
      title: "Dağıtım silinsin mi?",
      description: `${title(p)}, ${formatMoney(p.amount)}. Ekip bu payı artık görmez.`,
      confirmLabel: "Sil",
      tone: "danger",
    }))) return;
    await run(() => deleteTips(p.id), "Dağıtım silinemedi. Tekrar dene.");
  }

  return (
    <div>
      <PageHeader
        title="Bahşiş"
        description="Toplanan bahşişi çalışılan saate göre ekibe paylaştır."
        actions={pools.length > 0 && <Button type="button" leftIcon={<HandCoins />} onClick={() => setDistributing(true)}>Bahşiş dağıt</Button>}
      >
        <SegmentedControl<View>
          label="Görünüm"
          value={view}
          onChange={setView}
          options={[{ value: "pools", label: "Dağıtımlar" }, { value: "points", label: "Pozisyon puanları" }]}
        />
      </PageHeader>

      {error && <div className="mb-4"><Alert tone="danger" onDismiss={() => setError(null)}>{error}</Alert></div>}

      {view === "points" ? (
        <TipPoints positions={positions} owner={owner} />
      ) : !selected ? (
        <EmptyState
          bordered
          icon={<HandCoins />}
          title="Henüz bahşiş dağıtılmadı"
          description="Tarihi ve toplanan tutarı yaz; saatler puantajdan gelir, herkes kendi payını görür."
          action={<Button type="button" leftIcon={<HandCoins />} onClick={() => setDistributing(true)}>Bahşiş dağıt</Button>}
        />
      ) : (
        <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[18rem_minmax(0,1fr)]">
          <div className="lg:hidden">
            <Select controlSize="lg" aria-label="Dağıtım seç" value={selected.id} onChange={(e) => setSelectedId(e.target.value)}>
              {pools.map((p) => <option key={p.id} value={p.id}>{title(p)}, {formatMoney(p.amount)}</option>)}
            </Select>
          </div>
          <Card className="hidden overflow-hidden lg:block">
            <ul className="max-h-[36rem] divide-y divide-line overflow-y-auto">
              {pools.map((p) => (
                <li key={p.id}>
                  <button
                    type="button"
                    aria-current={p.id === selected.id || undefined}
                    onClick={() => setSelectedId(p.id)}
                    className={cn("flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors", p.id === selected.id ? "bg-subtle" : "hover:bg-subtle/60")}
                  >
                    <span>
                      <span className="block text-sm font-medium text-ink">{title(p)}</span>
                      <span className="block text-[13px] text-muted">{p.paidAt ? "Ödendi" : "Ödenmedi"}</span>
                    </span>
                    <span className="text-sm tabular-nums text-ink">{formatMoney(p.amount)}</span>
                  </button>
                </li>
              ))}
            </ul>
          </Card>

          <Card className="overflow-hidden">
            <CardHeader
              divider
              title={<span className="flex flex-wrap items-center gap-2">{title(selected)}<Badge tone={selected.paidAt ? "success" : "neutral"}>{selected.paidAt ? "Ödendi" : "Ödenmedi"}</Badge></span>}
              description={`${selected.createdBy}, ${formatInstant(selected.createdAt)}`}
              actions={
                selected.paidAt ? (
                  owner && <Button type="button" variant="secondary" size="sm" leftIcon={<Undo2 />} disabled={busy} onClick={() => run(() => markTipsPaid(selected.id, false), "Kaydedilemedi. Tekrar dene.")}>Geri al</Button>
                ) : (
                  <>
                    <Button type="button" variant="secondary" size="sm" leftIcon={<Check />} disabled={busy} onClick={() => pay(selected)}>Ödendi</Button>
                    <IconButton type="button" label="Dağıtımı sil" disabled={busy} onClick={() => remove(selected)}><Trash2 /></IconButton>
                  </>
                )
              }
            />
            <Table>
              <THead>
                <tr><TH>Kişi</TH><TH align="right" className="px-2!">Saat</TH><TH align="right" className="px-2!">Puan</TH><TH align="right">Pay</TH></tr>
              </THead>
              <TBody>
                {selected.shares.map((s) => (
                  <TR key={s.userId}>
                    <TD>
                      <span className="font-medium text-ink">{s.name}</span>
                      {s.isAdjusted && <span className="block text-xs text-muted">Elle düzeltildi</span>}
                    </TD>
                    <TD align="right" className="px-2!">{formatHours(s.hours)}</TD>
                    <TD align="right" className="px-2!">{formatNumber(s.points)}</TD>
                    <TD align="right" className="font-medium text-ink">{formatMoney(s.amount)}</TD>
                  </TR>
                ))}
              </TBody>
              <tfoot>
                <tr className="border-t border-line bg-subtle/70">
                  <TD className="font-medium text-ink">Toplam</TD>
                  <TD align="right" className="px-2!">{formatHours(selected.shares.reduce((a, s) => a + s.hours, 0))}</TD>
                  <TD />
                  <TD align="right" className="font-semibold text-ink">{formatMoney(selected.amount)}</TD>
                </tr>
              </tfoot>
            </Table>
          </Card>
        </div>
      )}

      <p className="mt-6 max-w-prose text-[13px] text-muted">
        Bahşiş bordroya eklenmez. Vergi ve SGK yönünü dağıtmadan önce mali müşavirine sor.
      </p>

      {distributing && (
        <DistributeModal
          branchId={branchId}
          meId={meId}
          today={today}
          onClose={() => setDistributing(false)}
          onDone={(id) => { setDistributing(false); setView("pools"); setSelectedId(id); router.refresh(); }}
        />
      )}
      {confirmDialog}
    </div>
  );
}
