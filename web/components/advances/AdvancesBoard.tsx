"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Banknote, ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { ApiClientError, cancelExpense, updateAdvanceSettings } from "@/lib/api-client";
import { formatDayShort, formatInstant, formatMonthYear } from "@/lib/date";
import { formatMoney } from "@/lib/format";
import { shiftMonth } from "@/lib/hours";
import { moneyShort, signedItem, toKurus } from "@/lib/pay";
import { PAY_KIND } from "@/lib/status";
import { PayKind, PayStatus, type ExpenseDto, type PayItemDto, type PayItemsDto } from "@/lib/types";
import { useReveal } from "@/lib/use-reveal";
import {
  Alert, Avatar, Badge, Button, ButtonLink, Card, CardBody, CardHeader, Checkbox, EmptyState, PageHeader, PeriodLabel, PeriodNav, SegmentedControl, useConfirm,
} from "@/components/ui";
import PayItemModal from "@/components/pay/PayItemModal";
import CancelPayItemModal from "@/components/pay/CancelPayItemModal";
import DecideAdvanceModal from "./DecideAdvanceModal";

type Filter = number | "all";
const EXPENSE = -1;
// Kalemler ve giderler tek listede: veriliş/harcama günü yeni olan üstte.
type Row = { day: string; createdAt: string } & ({ item: PayItemDto; expense?: never } | { expense: ExpenseDto; item?: never });
const href = (month: string) => `/avans?month=${month}`;

export default function AdvancesBoard({
  data,
  month,
  lastMonth,
  people,
  allowRequests,
  expenses,
  branches,
}: {
  data: PayItemsDto;
  month: string; // yyyy-MM
  /** Taksitler ileri aylara yazılır: en son gidilebilen ay. */
  lastMonth: string;
  people: { id: string; name: string }[];
  allowRequests: boolean | null; // alınamadıysa null
  expenses: ExpenseDto[] | null; // yalnız sahipte dolu; alınamadıysa null
  branches: { id: string; name: string }[];
}) {
  const router = useRouter();
  const [filter, setFilter] = useState<Filter>("all");
  const [showClosed, setShowClosed] = useState(false);
  const [adding, setAdding] = useState(false);
  const [deciding, setDeciding] = useState<{ item: PayItemDto; approve: boolean } | null>(null);
  const [cancelling, setCancelling] = useState<PayItemDto | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const successRef = useReveal(success);
  const [allow, setAllow] = useState(allowRequests);
  const [savingSetting, setSavingSetting] = useState(false);
  const [settingError, setSettingError] = useState<string | null>(null);
  const { confirm, confirmDialog } = useConfirm();
  const [expenseError, setExpenseError] = useState<string | null>(null);

  const pending = data.items.filter((i) => i.status === PayStatus.Requested);
  const ofMonth = data.items.filter((i) => i.month === `${month}-01` && i.status !== PayStatus.Requested);
  const spent = expenses ?? [];
  const count = ofMonth.length + spent.length;
  const dropped = ofMonth.filter((i) => i.status !== PayStatus.Active).length + spent.filter((e) => e.cancelled).length;
  const rows: Row[] = [
    ...ofMonth
      .filter((i) => (showClosed || i.status === PayStatus.Active) && (filter === "all" || i.kind === filter))
      .map((item) => ({ item, day: item.givenOn, createdAt: item.createdAt })),
    ...spent
      .filter((e) => (showClosed || !e.cancelled) && (filter === "all" || filter === EXPENSE))
      .map((expense) => ({ expense, day: expense.spentOn, createdAt: expense.createdAt })),
  ].sort((a, b) => b.day.localeCompare(a.day) || b.createdAt.localeCompare(a.createdAt));
  const spentTotal = spent.filter((e) => !e.cancelled).reduce((sum, e) => sum + toKurus(e.amount), 0) / 100;
  const total = (kind: number) =>
    ofMonth.filter((i) => i.status === PayStatus.Active && i.kind === kind).reduce((sum, i) => sum + toKurus(i.amount), 0) / 100;
  const monthLabel = formatMonthYear(`${month}-01`);

  function done(text: string) {
    setAdding(false);
    setDeciding(null);
    setCancelling(null);
    setSuccess(text);
    router.refresh();
  }

  async function removeExpense(e: ExpenseDto) {
    setSuccess(null);
    setExpenseError(null);
    const ok = await confirm({
      title: "Gider iptal edilsin mi?",
      description: `${e.title}, ${formatMoney(e.amount)}.`,
      confirmLabel: "Gideri iptal et",
      tone: "danger",
    });
    if (!ok) return;
    try {
      await cancelExpense(e.id);
      done("Gider iptal edildi.");
    } catch (err) {
      setExpenseError(err instanceof ApiClientError ? err.message : "Gider iptal edilemedi.");
    }
  }

  async function toggle(next: boolean) {
    setAllow(next);
    setSettingError(null);
    setSavingSetting(true);
    try {
      await updateAdvanceSettings(next);
      router.refresh();
    } catch (err) {
      setAllow(!next);
      setSettingError(err instanceof ApiClientError ? err.message : "Ayar kaydedilemedi.");
    } finally {
      setSavingSetting(false);
    }
  }

  const addButton = (
    <Button type="button" leftIcon={<Plus />} onClick={() => { setSuccess(null); setAdding(true); }}>Kalem ekle</Button>
  );

  return (
    <>
      <PageHeader
        title="Avans ve Ek Ödeme"
        description={data.canEdit ? "Ücretten düşecek, ücrete eklenecek kalemler ve işletme giderleri." : "Ay sonunda ücretten düşecek ve ücrete eklenecek kalemler."}
        actions={
          <>
            <PeriodNav label="Ay" className="max-sm:min-w-0 max-sm:flex-1 max-sm:justify-between">
              <ButtonLink href={href(shiftMonth(month, -1))} variant="ghost" iconOnly aria-label="Önceki ay" title="Önceki ay">
                <ChevronLeft />
              </ButtonLink>
              <PeriodLabel>{monthLabel}</PeriodLabel>
              {month >= lastMonth ? (
                <span className="size-10 desk:size-9" />
              ) : (
                <ButtonLink href={href(shiftMonth(month, 1))} variant="ghost" iconOnly aria-label="Sonraki ay" title="Sonraki ay">
                  <ChevronRight />
                </ButtonLink>
              )}
            </PeriodNav>
            {data.canEdit && count > 0 && addButton}
          </>
        }
      />

      <div className="space-y-6">
        {success && <Alert ref={successRef} tone="success" onDismiss={() => setSuccess(null)}>{success}</Alert>}
        {expenses === null && <Alert tone="danger">Giderler alınamadı. Sayfayı yenile.</Alert>}
        {expenseError && <Alert tone="danger" onDismiss={() => setExpenseError(null)}>{expenseError}</Alert>}
        {!data.canEdit && <Alert tone="info">Kalemleri işletme sahibi ekler. Burada yalnız görebilirsin.</Alert>}

        {pending.length > 0 && (
          <Card className="overflow-hidden">
            <CardHeader divider title="Bekleyen talepler" />
            <ul className="divide-y divide-line">
              {pending.map((i) => (
                <li key={i.id} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center">
                  <div className="flex min-w-0 flex-1 items-start gap-3">
                    <Avatar name={i.fullName} />
                    <div className="min-w-0">
                      <p className="font-medium text-ink">{i.fullName}</p>
                      {i.note && <p className="text-[13px] text-muted wrap-anywhere">{i.note}</p>}
                      <p className="text-xs text-muted">{formatInstant(i.createdAt)} tarihinde istedi</p>
                    </div>
                  </div>
                  <p className="text-2xl font-semibold tracking-tight tabular-nums text-ink sm:text-right">{formatMoney(i.amount)}</p>
                  {data.canEdit && (
                    <div className="flex gap-2 max-sm:*:flex-1">
                      <Button type="button" variant="danger-soft" size="sm" onClick={() => setDeciding({ item: i, approve: false })}>Reddet</Button>
                      <Button type="button" variant="success" size="sm" onClick={() => setDeciding({ item: i, approve: true })}>Onayla</Button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </Card>
        )}

        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <SegmentedControl<Filter>
              label="Kalem türü"
              className="max-sm:[&>button]:px-1.5"
              value={filter}
              onChange={setFilter}
              options={[
                { value: "all", label: "Tümü" },
                { value: PayKind.Advance, label: PAY_KIND[PayKind.Advance] },
                { value: PayKind.Deduction, label: PAY_KIND[PayKind.Deduction] },
                { value: PayKind.Bonus, label: PAY_KIND[PayKind.Bonus] },
                ...(data.canEdit ? [{ value: EXPENSE, label: "Gider" }] : []),
              ]}
            />
            {dropped > 0 && (
              <label className="flex min-h-10 items-center gap-2 text-[13px] text-muted desk:min-h-8">
                <Checkbox checked={showClosed} onChange={(e) => setShowClosed(e.target.checked)} />
                İptal ve retleri göster ({dropped})
              </label>
            )}
          </div>

          <Card className="overflow-hidden">
            {rows.length === 0 ? (
              <EmptyState
                icon={<Banknote />}
                title={count === 0 ? "Bu ay kalem yok" : "Bu filtrede kalem yok"}
                description={
                  data.canEdit
                    ? "Verdiğin avansı, ek ödemeyi, kesintiyi ya da işletme giderini ekle. Gider kimsenin ücretine yazılmaz."
                    : "İşletme sahibi avans, ek ödeme ya da kesinti ekleyince burada görünür."
                }
                action={data.canEdit && count === 0 ? addButton : undefined}
              />
            ) : (
              <ul className="divide-y divide-line">
                {rows.map(({ item: i, expense: e }) => i ? (
                  <li key={i.id} className="group/row flex items-start gap-3 px-5 py-3.5">
                    <div className="min-w-0 flex-1">
                      <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
                        <span className="font-medium text-ink">{i.fullName}</span>
                        <Badge quiet tone={i.kind === PayKind.Bonus ? "success" : i.kind === PayKind.Deduction ? "warning" : "neutral"}>{PAY_KIND[i.kind]}</Badge>
                        {i.status !== PayStatus.Active && <Badge quiet>{i.status === PayStatus.Rejected ? "Reddedildi" : "İptal edildi"}</Badge>}
                      </p>
                      {i.title && <p className="text-sm text-ink-soft wrap-anywhere">{i.title}</p>}
                      {i.note && <p className="text-[13px] text-muted wrap-anywhere">{i.note}</p>}
                      <p className="text-xs text-muted">
                        {formatDayShort(i.givenOn)}
                        {i.partCount > 1 && `, ${i.partNo}/${i.partCount} taksit`}
                        {i.status === PayStatus.Active && i.monthClosed && ", ay kapandı"}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className={i.status === PayStatus.Active ? "font-medium tabular-nums text-ink" : "tabular-nums text-faint line-through"}>
                        {signedItem(i.kind, i.amount)}
                      </p>
                      {data.canEdit && i.status === PayStatus.Active && !i.monthClosed && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="-mr-3 text-faint! group-hover/row:text-ink! group-focus-within/row:text-ink!"
                          onClick={() => { setSuccess(null); setCancelling(i); }}
                        >
                          İptal et<span className="sr-only">: {i.fullName}, {i.title ?? PAY_KIND[i.kind]}</span>
                        </Button>
                      )}
                    </div>
                  </li>
                ) : (
                  <li key={e.id} className="group/row flex items-start gap-3 px-5 py-3.5">
                    <div className="min-w-0 flex-1">
                      <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
                        <span className="font-medium text-ink wrap-anywhere">{e.title}</span>
                        <Badge quiet>Gider</Badge>
                        {e.cancelled && <Badge quiet>İptal edildi</Badge>}
                      </p>
                      {e.note && <p className="text-[13px] text-muted wrap-anywhere">{e.note}</p>}
                      <p className="text-xs text-muted">
                        {formatDayShort(e.spentOn)}
                        {e.branchName ? `, ${e.branchName}` : branches.length > 1 && ", bütün işletme"}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className={e.cancelled ? "tabular-nums text-faint line-through" : "font-medium tabular-nums text-ink"}>{moneyShort(e.amount)}</p>
                      {!e.cancelled && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="-mr-3 text-faint! group-hover/row:text-ink! group-focus-within/row:text-ink!"
                          onClick={() => removeExpense(e)}
                        >
                          İptal et<span className="sr-only">: {e.title}</span>
                        </Button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
            {count > 0 && (
              <dl
                className={`grid gap-3 border-t border-line bg-subtle/50 px-5 py-3.5 max-[359px]:grid-cols-1 ${
                  data.canEdit && expenses ? "grid-cols-2 sm:grid-cols-4" : "grid-cols-3"
                }`}
              >
                {[PayKind.Advance, PayKind.Deduction, PayKind.Bonus].map((k) => (
                  <div key={k} className="sm:text-right">
                    <dt className="text-xs text-muted">{PAY_KIND[k]} toplamı</dt>
                    <dd className="font-semibold tabular-nums text-ink">{moneyShort(total(k))}</dd>
                  </div>
                ))}
                {data.canEdit && expenses && (
                  <div className="sm:text-right">
                    <dt className="text-xs text-muted">Gider toplamı</dt>
                    <dd className="font-semibold tabular-nums text-ink">{moneyShort(spentTotal)}</dd>
                  </div>
                )}
              </dl>
            )}
          </Card>
        </div>

        {data.canEdit && allow !== null && (
          <Card>
            <CardBody className="space-y-2">
              {settingError && <Alert tone="danger">{settingError}</Alert>}
              <label className="flex items-start gap-3">
                <Checkbox className="mt-0.5" checked={allow} disabled={savingSetting} onChange={(e) => toggle(e.target.checked)} />
                <span>
                  <span className="block font-medium text-ink">Personel uygulamadan avans isteyebilsin</span>
                  <span className="block text-[13px] text-muted" aria-live="polite">
                    {allow ? "Açık: talepler burada onayını bekler." : "Kapalı: personel talep açamaz."}
                  </span>
                </span>
              </label>
            </CardBody>
          </Card>
        )}
      </div>

      {adding && <PayItemModal people={people} month={month} expenses={data.canEdit ? { branches } : undefined} onClose={() => setAdding(false)} onSaved={done} />}
      {deciding && <DecideAdvanceModal item={deciding.item} approve={deciding.approve} onClose={() => setDeciding(null)} onDone={done} />}
      {cancelling && <CancelPayItemModal item={cancelling} name={cancelling.fullName} onClose={() => setCancelling(null)} onDone={done} />}
      {confirmDialog}
    </>
  );
}
