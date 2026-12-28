"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { FREE_DAYS, addDays, deleteTenant, freeTimeConfirm, getTenantHistory, giveFreeTime, markPaid, setSuspended } from "@/lib/admin";
import { formatInstant, formatInstantDate } from "@/lib/date";
import { formatMoney } from "@/lib/format";
import { SUBSCRIPTION_BADGE } from "@/lib/subscription";
import { SubscriptionState, type AdminEventDto, type AdminHistoryDto, type AdminTenantDto } from "@/lib/types";
import { Alert, Badge, Button, Field, Input, Modal, ModalBody, SegmentedControl, Skeleton, useConfirm } from "@/components/ui";
import { TenantTalk } from "./TenantTalk";

type Tab = "talk" | "time";
type Mode = "payment" | "days";

export function TenantModal({ tenant, onClose }: { tenant: AdminTenantDto; onClose: () => void }) {
  const router = useRouter();
  const { confirm, confirmDialog } = useConfirm();
  const [tab, setTab] = useState<Tab>("talk");
  const [history, setHistory] = useState<AdminHistoryDto | null>(null);
  const events = history?.events ?? null;
  const [mode, setMode] = useState<Mode>("days");
  const [months, setMonths] = useState("1");
  const [amount, setAmount] = useState(String(tenant.monthly));
  const [days, setDays] = useState("7");
  const [note, setNote] = useState("");
  const [typedName, setTypedName] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(
    () => getTenantHistory(tenant.id).then(setHistory, () => setMsg({ ok: false, text: "Geçmiş yüklenemedi." })),
    [tenant.id],
  );
  useEffect(() => {
    void load();
  }, [load]);

  const suspended = tenant.status.state === SubscriptionState.Suspended;
  const badge = SUBSCRIPTION_BADGE[tenant.status.state];

  async function run(action: () => Promise<unknown>, done: string): Promise<boolean> {
    setBusy(true);
    setMsg(null);
    try {
      await action();
      setMsg({ ok: true, text: done });
      setNote("");
      await load();
      router.refresh();
      return true;
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : "İşlem tamamlanamadı." });
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (mode === "days") {
      const n = Number(days);
      await run(() => addDays(tenant.id, n, note), n > 0 ? `${n} gün eklendi.` : `${-n} gün düşüldü.`);
      return;
    }
    const [m, a] = [Number(months), Number(amount)];
    const ok = await confirm({
      title: "Ödeme işlensin mi?",
      description: `${tenant.name}: ${formatMoney(a)}, ${m} ay. Yalnız para hesabına geçtiyse onayla.`,
      confirmLabel: "Ödemeyi işle",
    });
    if (ok) await run(() => markPaid(tenant.id, m, a, note), `Ödeme işlendi, ${m} ay eklendi.`);
  }

  async function giveFree() {
    if (await confirm(freeTimeConfirm(tenant))) await run(() => giveFreeTime(tenant.id), `${FREE_DAYS} gün ücretsiz verildi.`);
  }

  async function toggleSuspend() {
    const ok = await confirm(
      suspended
        ? { title: `${tenant.name} yeniden açılsın mı?`, description: "Süresi bitmediyse hemen kullanmaya devam eder.", confirmLabel: "Yeniden aç" }
        : { title: `${tenant.name} askıya alınsın mı?`, description: "Kayıtları durur ama kimse değişiklik yapamaz.", confirmLabel: "Askıya al", tone: "danger" },
    );
    if (ok) await run(() => setSuspended(tenant.id, !suspended), suspended ? "İşletme yeniden açıldı." : "İşletme askıya alındı.");
  }

  // Adı yazmak onayın kendisidir; ayrıca pencere açılmaz.
  async function onDelete(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      await deleteTenant(tenant.id, typedName);
      router.refresh();
      onClose();
    } catch (err) {
      setMsg({ ok: false, text: err instanceof Error ? err.message : "İşletme silinemedi." });
      setBusy(false);
    }
  }

  return (
    <>
      <Modal title={tenant.name} description={[tenant.ownerName, tenant.ownerEmail].filter(Boolean).join(", ")} size="lg" onClose={onClose} dismissible={!busy}>
        <ModalBody>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-ink-soft">
            <Badge tone={badge.tone}>{badge.label}</Badge>
            <span>Bitiş {formatInstantDate(tenant.status.endsAt)}</span>
            <span className="text-muted">Aylık {formatMoney(tenant.monthly)}</span>
            <span className="text-muted">
              {tenant.kvkkAcceptedAt
                ? `KVKK metni ve koşullar ${formatInstantDate(tenant.kvkkAcceptedAt)}, metin sürümü ${tenant.kvkkVersion}`
                : "KVKK kaydı yok"}
            </span>
          </div>
          <SegmentedControl
            label="Bölüm"
            value={tab}
            onChange={(t) => {
              setTab(t);
              setMsg(null);
            }}
            options={[
              { value: "talk", label: "Görüşme" },
              { value: "time", label: "Süre ve ödeme" },
            ]}
          />
          {msg && <Alert tone={msg.ok ? "success" : "danger"}>{msg.text}</Alert>}
          {tab === "talk" ? (
            <TenantTalk tenant={tenant} history={history} busy={busy} run={run} />
          ) : (
            <>
              <Button type="button" className="touch:h-10 max-sm:w-full" disabled={busy} onClick={giveFree}>
                {FREE_DAYS} gün ücretsiz ver
              </Button>

              <form onSubmit={onSubmit} className="space-y-4 rounded-xl border border-line p-4">
                <SegmentedControl
                  label="İşlem"
                  value={mode}
                  onChange={setMode}
                  options={[
                    { value: "days", label: "Başka süre" },
                    { value: "payment", label: "Ödeme al" },
                  ]}
                />
                {mode === "payment" ? (
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="Kaç ay" htmlFor="months">
                      <Input
                        id="months"
                        type="number"
                        required
                        min={1}
                        max={24}
                        className="touch:h-10"
                        value={months}
                        onChange={(e) => {
                          setMonths(e.target.value);
                          setAmount(String(tenant.monthly * (Number(e.target.value) || 0)));
                        }}
                      />
                    </Field>
                    <Field label="Alınan tutar (TL)" htmlFor="amount">
                      <Input id="amount" type="number" required min={0} step="0.01" className="touch:h-10" value={amount} onChange={(e) => setAmount(e.target.value)} />
                    </Field>
                  </div>
                ) : (
                  <Field label="Kaç gün" htmlFor="days" hint="Yanlış girilen süreyi düşmek için eksi yaz (ör. -7).">
                    <Input id="days" type="number" required min={-366} max={366} className="touch:h-10" value={days} onChange={(e) => setDays(e.target.value)} />
                  </Field>
                )}
                <Field label="Not" htmlFor="note" optional>
                  <Input id="note" maxLength={500} className="touch:h-10" value={note} onChange={(e) => setNote(e.target.value)} />
                </Field>
                <Button type="submit" variant="secondary" loading={busy} className="touch:h-10 max-sm:w-full">
                  {mode === "payment" ? "Ödemeyi işle" : "Süreyi değiştir"}
                </Button>
              </form>

              <section aria-labelledby="gecmis">
                <h3 id="gecmis" className="text-heading text-ink">
                  İşlem geçmişi
                </h3>
                {events === null ? (
                  <Skeleton className="mt-3 h-10" />
                ) : events.length === 0 ? (
                  <p className="mt-2 text-sm text-muted">Henüz işlem yok.</p>
                ) : (
                  <ul className="mt-2 divide-y divide-line">
                    {events.map((e) => (
                      <li key={e.id} className="py-2.5 text-sm">
                        <div className="flex justify-between gap-3">
                          <span className="font-medium text-ink">{eventLabel(e)}</span>
                          <span className="shrink-0 text-xs text-muted">{formatInstant(e.createdAt)}</span>
                        </div>
                        <p className="break-words text-[13px] text-muted">
                          Yeni bitiş {formatInstantDate(e.endsAt)}
                          {e.note && `. ${e.note}`}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <div className="border-t border-line pt-4">
                <Button type="button" variant={suspended ? "secondary" : "danger-soft"} className="touch:h-10 max-sm:w-full" disabled={busy} onClick={toggleSuspend}>
                  {suspended ? "Yeniden aç" : "Askıya al"}
                </Button>
                {!suspended && <p className="mt-2 text-[13px] text-muted">Silmek için önce askıya al.</p>}
              </div>

              {suspended && (
                <form onSubmit={onDelete} className="space-y-3 rounded-xl border border-danger/30 p-4">
                  <div>
                    <h3 className="text-heading text-ink">İşletmeyi sil</h3>
                    <p className="mt-1 text-[13px] text-muted">
                      Bütün kayıtları, kullanıcıları ve fotoğrafları kalıcı silinir, geri alınamaz. Verilerinin kopyasını istediyse önce ver.
                    </p>
                  </div>
                  <Field label={`Onaylamak için “${tenant.name}” yaz`} htmlFor="delete-name">
                    <Input id="delete-name" autoComplete="off" className="touch:h-10" value={typedName} onChange={(e) => setTypedName(e.target.value)} />
                  </Field>
                  <Button type="submit" variant="danger" className="touch:h-10 max-sm:w-full" loading={busy} disabled={busy || typedName.trim() !== tenant.name.trim()}>
                    Kalıcı sil
                  </Button>
                </form>
              )}
            </>
          )}
        </ModalBody>
      </Modal>
      {confirmDialog}
    </>
  );
}

function eventLabel(e: AdminEventDto): string {
  if (e.type === 1) return `Ödeme: ${formatMoney(e.amount ?? 0)}, ${e.months} ay`;
  if (e.type === 2) return "Askıya alındı";
  if (e.type === 3) return "Yeniden açıldı";
  if (e.type === 4) return `Kart kodu: ${e.days} gün eklendi`;
  return (e.days ?? 0) > 0 ? `${e.days} gün eklendi` : `${-(e.days ?? 0)} gün düşüldü`;
}
