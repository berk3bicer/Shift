"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { HandCoins, Mail, Trash2 } from "lucide-react";
import { Alert, Avatar, Badge, Button, Card, EmptyState, IconButton, PageHeader, buttonStyles, useConfirm } from "@/components/ui";
import { deletePriceRequest, setPriceRequestHandled } from "@/lib/admin";
import { formatInstant } from "@/lib/date";
import { BUSINESS_TYPES, needLabels, teamText } from "@/lib/price-request";
import type { AdminPriceRequestDto } from "@/lib/types";
import { useAdmin } from "./AdminShell";
import { PhoneLinks } from "./PhoneLinks";

// Sitedeki "Fiyat iste" formunu dolduranlar. Ulaşılan aşağı iner; 6 ayı dolan kendiliğinden silinir.
export function RequestList() {
  const { requests } = useAdmin();
  const router = useRouter();
  const { confirm, confirmDialog } = useConfirm();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const open = requests.filter((r) => !r.handledAt);
  const done = requests.filter((r) => r.handledAt);

  async function run(id: string, action: () => Promise<unknown>) {
    setBusyId(id);
    setError(null);
    try {
      await action();
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "İşlem tamamlanamadı.");
    } finally {
      setBusyId(null);
    }
  }

  async function remove(r: AdminPriceRequestDto) {
    const ok = await confirm({
      title: `${r.business} isteği silinsin mi?`,
      description: "Adı, iletişim bilgisi ve yazdıkları silinir, geri alınamaz.",
      confirmLabel: "İsteği sil",
      tone: "danger",
    });
    if (ok) await run(r.id, () => deletePriceRequest(r.id));
  }

  const list = (items: AdminPriceRequestDto[]) => (
    <ul className="grid items-start gap-4 xl:grid-cols-2">
      {items.map((r) => (
        <li key={r.id} className="min-w-0">
          <RequestCard
            request={r}
            busy={busyId === r.id}
            onHandled={() => void run(r.id, () => setPriceRequestHandled(r.id, !r.handledAt))}
            onRemove={() => void remove(r)}
          />
        </li>
      ))}
    </ul>
  );

  return (
    <>
      {confirmDialog}
      <PageHeader title="Fiyat istekleri" description="Siteden fiyat isteyenler. Yazdıkları en geç 6 ay sonra kendiliğinden silinir." />
      {error && <Alert tone="danger" className="mb-4">{error}</Alert>}
      {open.length > 0 ? list(open) : (
        <EmptyState bordered icon={<HandCoins />} title="Bekleyen istek yok" description="Biri sitedeki Fiyat iste formunu doldurunca burada görünür." />
      )}
      {done.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-3 text-[15px] font-medium text-ink">Ulaştıkların ({done.length})</h2>
          {list(done)}
        </section>
      )}
    </>
  );
}

function RequestCard({ request: r, busy, onHandled, onRemove }: {
  request: AdminPriceRequestDto;
  busy: boolean;
  onHandled: () => void;
  onRemove: () => void;
}) {
  const needs = needLabels(r.needs);
  const type = BUSINESS_TYPES.find((t) => t.value === r.type)?.label;
  return (
    <Card className="p-5">
      <div className="flex items-center gap-3">
        <Avatar name={r.name} />
        <div className="min-w-0 flex-1">
          <p className="wrap-anywhere text-sm font-medium text-ink">{r.business}</p>
          <p className="wrap-anywhere text-xs text-muted">{r.name}, {formatInstant(r.createdAt)}</p>
        </div>
        <IconButton type="button" label={`${r.business}: isteği sil`} disabled={busy} onClick={onRemove}><Trash2 /></IconButton>
      </div>
      <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
        <dt className="text-muted">Ekip</dt>
        <dd className="text-ink">{teamText(r)}</dd>
        {type && <><dt className="text-muted">Alan</dt><dd className="text-ink">{type}</dd></>}
        <dt className="text-muted">E-posta</dt>
        <dd className="select-all wrap-anywhere text-ink">{r.email}</dd>
        {r.phone && <><dt className="text-muted">Telefon</dt><dd className="select-all tabular-nums text-ink">{r.phone}</dd></>}
      </dl>
      {needs.length > 0 && (
        <ul aria-label="Düzene sokmak istedikleri" className="mt-3.5 flex flex-wrap gap-1.5">
          {needs.map((n) => <li key={n}><Badge tone="neutral">{n}</Badge></li>)}
        </ul>
      )}
      {r.message && <p className="mt-3.5 whitespace-pre-wrap wrap-anywhere text-sm text-ink-soft">{r.message}</p>}
      <div className="mt-4 flex flex-wrap gap-2">
        <Button type="button" size="sm" variant={r.handledAt ? "secondary" : "primary"} loading={busy} onClick={onHandled}>
          {r.handledAt ? "Bekleyene al" : "Ulaştım"}
        </Button>
        <a
          href={`mailto:${r.email}?subject=${encodeURIComponent("Shiftle fiyat isteğin")}`}
          className={buttonStyles({ variant: "secondary", size: "sm" })}
        >
          <Mail aria-hidden="true" />
          E-posta yaz
        </a>
        {r.phone && <PhoneLinks phone={r.phone} name={r.business} />}
      </div>
    </Card>
  );
}
