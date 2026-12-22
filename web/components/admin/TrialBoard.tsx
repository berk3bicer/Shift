"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Alert, Badge, Button, PageHeader, useConfirm } from "@/components/ui";
import { FREE_DAYS, freeTimeConfirm, giveFreeTime } from "@/lib/admin";
import { cn } from "@/lib/cn";
import { formatDayShort, formatInstantDate } from "@/lib/date";
import { daysTone, trialColumns, type DaysTone } from "@/lib/trials";
import type { AdminTenantDto } from "@/lib/types";
import { useAdmin } from "./AdminShell";
import { PhoneLinks } from "./PhoneLinks";
import { SetupMeter } from "./SetupMeter";

const DOT = { danger: "bg-danger", warning: "bg-warning", success: "bg-success", neutral: "bg-faint" };
const NUMBER: Record<DaysTone, string> = { danger: "text-danger-ink", warning: "text-warning-ink", neutral: "text-ink" };
const BAR: Record<DaysTone, string> = { danger: "bg-danger", warning: "bg-warning", neutral: "bg-coffee" };

// Deneme takibi: sütun = ne kadar süre kaldı. En acil olan solda (telefonda üstte).
export function TrialBoard() {
  const { tenants } = useAdmin();
  const router = useRouter();
  const { confirm, confirmDialog } = useConfirm();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function give(t: AdminTenantDto) {
    if (!(await confirm(freeTimeConfirm(t)))) return;
    setBusyId(t.id);
    setMsg(null);
    try {
      await giveFreeTime(t.id);
      setMsg({ ok: true, text: `${t.name}: ${FREE_DAYS} gün ücretsiz verildi.` });
      router.refresh();
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : "İşlem tamamlanamadı." });
    } finally {
      setBusyId(null);
    }
  }

  return (
    <>
      <PageHeader title="Denemeler" description="Kimin süresi ne zaman bitiyor, tek bakışta gör. Karta tıklayınca işletme açılır." />
      {msg && (
        <Alert tone={msg.ok ? "success" : "danger"} onDismiss={() => setMsg(null)} className="mb-4">
          {msg.text}
        </Alert>
      )}
      <div className="grid items-start gap-4 md:grid-cols-2 xl:grid-cols-4">
        {trialColumns(tenants).map((c) => (
          <section key={c.key} aria-labelledby={`col-${c.key}`} className="rounded-2xl bg-subtle p-2.5">
            <div className="flex items-start gap-2 px-2 pb-3 pt-1.5">
              <span aria-hidden="true" className={cn("mt-[7px] size-2 shrink-0 rounded-full", DOT[c.tone])} />
              <div className="min-w-0">
                <h2 id={`col-${c.key}`} className="text-heading text-ink">
                  {c.title}
                </h2>
                <p className="text-xs text-muted">{c.hint}</p>
              </div>
              <span className="ml-auto rounded-md bg-surface px-1.5 text-xs font-medium leading-5 tabular-nums text-ink-soft">{c.tenants.length}</span>
            </div>
            {c.tenants.length === 0 ? (
              <p className="rounded-xl border border-dashed border-line-strong px-3 py-6 text-center text-[13px] text-muted">İşletme yok</p>
            ) : (
              <ul className="space-y-2.5">
                {c.tenants.map((t) => (
                  <TrialCard key={t.id} tenant={t} busy={busyId === t.id} onGive={() => give(t)} />
                ))}
              </ul>
            )}
          </section>
        ))}
      </div>
      {confirmDialog}
    </>
  );
}

function TrialCard({ tenant: t, busy, onGive }: { tenant: AdminTenantDto; busy: boolean; onGive: () => void }) {
  const { openTenant } = useAdmin();
  const running = t.status.canWrite;
  const tone = daysTone(t.status.daysLeft);
  return (
    <li className="relative rounded-xl border border-line bg-surface p-4 shadow-card transition-[border-color,box-shadow] duration-200 hover:border-line-strong hover:shadow-float">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          {/* Düğmenin alanı bütün karta yayılır; alttaki düğmeler onun üstünde durur. */}
          <button type="button" onClick={() => openTenant(t.id)} className="block max-w-full truncate text-left text-sm font-semibold text-ink after:absolute after:inset-0 after:rounded-xl">
            {t.name}
          </button>
          <p className="mt-0.5 truncate text-[13px] text-muted">{t.ownerName ?? "Sahip yok"}</p>
        </div>
        {running ? (
          <p className={cn("shrink-0 text-right leading-none", NUMBER[tone])}>
            <span className="text-[22px] font-semibold tabular-nums tracking-tight">{t.status.daysLeft}</span>
            <span className="ml-1 text-xs font-medium">gün</span>
          </p>
        ) : (
          <Badge tone="neutral">Bitti</Badge>
        )}
      </div>

      {running && (
        <div aria-hidden="true" className="mt-3 h-1.5 overflow-hidden rounded-full bg-subtle">
          <div className={cn("h-full rounded-full", BAR[tone])} style={{ width: `${Math.min(t.status.daysLeft / FREE_DAYS, 1) * 100}%` }} />
        </div>
      )}

      <dl className="mt-3 space-y-1.5 text-xs">
        <Row label="Bitiş">{formatInstantDate(t.status.endsAt)}</Row>
        <Row label="Kurulum">
          <SetupMeter tenant={t} />
        </Row>
        {t.callBackOn && <Row label="Tekrar ara">{formatDayShort(t.callBackOn)}</Row>}
      </dl>

      <div className="relative z-10 mt-3 flex gap-1.5 border-t border-line pt-3">
        <Button type="button" variant="secondary" size="sm" loading={busy} aria-label={`${t.name}: ${FREE_DAYS} gün ücretsiz ver`} onClick={onGive}>
          {FREE_DAYS} gün ver
        </Button>
        <span className="ml-auto flex gap-1.5">{t.ownerPhone && <PhoneLinks compact phone={t.ownerPhone} name={t.name} />}</span>
      </div>
    </li>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt className="text-muted">{label}</dt>
      <dd className="text-ink-soft">{children}</dd>
    </div>
  );
}
