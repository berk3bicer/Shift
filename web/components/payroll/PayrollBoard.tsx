"use client";

import { useState, useTransition } from "react";
import type { MonthReadinessDto, OvertimeRecordDto, OvertimeSummaryDto, PayItemsDto, StaffDto } from "@/lib/types";
import { PayStatus } from "@/lib/types";
import { closePeriod, setOvertimeApproval, unlockRecord, exportOvertimeCsv, ApiClientError } from "@/lib/api-client";
import { Download, Wallet } from "lucide-react";
import { addDaysIso, formatDayShort, formatMonthYear, todayIso } from "@/lib/date";
import { formatHours, formatMoney, formatNumber } from "@/lib/format";
import { grossParts, itemsNet, payable, slipLines } from "@/lib/pay";
import { useReveal } from "@/lib/use-reveal";
import {
  Alert,
  Avatar,
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  PageHeader,
  StatCard,
  StatGroup,
  Table,
  TBody,
  TD,
  TH,
  THead,
  TR,
  useConfirm,
} from "@/components/ui";
import { useRouter } from "next/navigation";
import CloseSteps from "./CloseSteps";
import PaySlipModal, { type Slip } from "./PaySlipModal";

// Pusulaya yazılan rakamlar: kapanan ayda donmuş kayıt, açık ayda canlı özet.
type Figures = Pick<
  OvertimeSummaryDto,
  | "totalHours" | "normalHours" | "overtimeHours" | "appliedHourlyRate" | "overtimeMultiplier"
  | "nightPremium" | "weekendPremium" | "holidayPremium" | "grossAmount"
>;

export default function PayrollBoard({
  initialRecords,
  staff,
  decidableIds,
  canClose,
  requireOvertimeApproval = false,
  summaries = [],
  summaryMonth = "",
  payData = null,
  readiness = null,
  canFixHours = false,
}: {
  initialRecords: OvertimeRecordDto[];
  staff: StaffDto[];
  canClose: boolean; // dönemi yalnız işletme sahibi kapatır ve açar
  decidableIds: string[]; // fazla mesaisini onaylayabildiğim kişiler
  requireOvertimeApproval?: boolean;
  summaries?: OvertimeSummaryDto[];
  summaryMonth?: string;
  payData?: PayItemsDto | null; // seçili ayın kalemleri; alınamadıysa null: ödenecek yazılmaz
  readiness?: MonthReadinessDto | null;
  canFixHours?: boolean;
}) {
  const router = useRouter();
  const { confirm, confirmDialog } = useConfirm();
  // records prop'tan DOĞRUDAN okunur (useState DEĞİL): router.refresh sonrası server
  // bileşeni yeni initialRecords ile yeniden render eder; useState(initialRecords) ilk
  // mount'tan sonra güncellenmez → bayatlardı. Kaynak tek: DB → prop.
  const records = initialRecords;

  // İçinde bulunulan ay "yyyy-MM" (İstanbul saati). Seçiciyle değiştirilebilir.
  const [selectedMonth, setSelectedMonth] = useState<string>(() => summaryMonth || todayIso().slice(0, 7));
  const [monthPending, startMonth] = useTransition();
  
  const [loading, setLoading] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const errorRef = useReveal(error);
  const [openUser, setOpenUser] = useState<string | null>(null);

  // Dönem sınırları DATE-ONLY "yyyy-MM-dd" (backend DateOnly bekler — ISO datetime
  // bind OLMAZ). from = ayın 1'i, to = ayın son günü.
  const year = parseInt(selectedMonth.split("-")[0]);
  const month = parseInt(selectedMonth.split("-")[1]) - 1; // 0-indexed
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const periodStart = `${selectedMonth}-01`;
  const periodEnd = `${selectedMonth}-${String(lastDay).padStart(2, "0")}`;

  // Personeli dönemin gerçek kaydıyla eşle. Backend periodStart "2026-06-01" döner;
  // date-only string'le KARŞILAŞTIR (eskiden ISO datetime'la kıyaslanıp hiç eşleşmiyordu).
  const gridData = staff.map(s => {
    const record = records.find(r => r.userId === s.id && r.periodStart === periodStart);
    // Onaylanan ayda donmuş kayıt, onaylanmayan ayda puantajdan canlı hesap gösterilir
    // (kilidi açılmış kayıttaki eski rakam değil: onaylanınca zaten yeniden hesaplanır).
    const live = selectedMonth === summaryMonth ? summaries.find((x) => x.userId === s.id) : undefined;
    const figures: Figures | null = record?.isLocked ? record : (live ?? record ?? null);
    const locked = !!record?.isLocked;
    const pay = selectedMonth === summaryMonth ? payData : null;
    const items = pay?.items.filter((i) => i.userId === s.id && i.status === PayStatus.Active && i.month === periodStart) ?? [];
    const gross = figures?.grossAmount ?? null;
    // Kapanan ayın rakamı sunucudan; açık ayda brüt + geçerli kalemler.
    const due = locked ? (record.payable ?? null) : pay ? payable(gross, items) : null;
    const net = locked ? { plus: record.bonus ?? 0, minus: (record.advance ?? 0) + (record.deduction ?? 0) } : itemsNet(items);
    const paidLeaveDays = pay?.paidLeaves.find((l) => l.userId === s.id)?.days ?? 0;
    return { staff: s, record: record || null, figures, items, due, net, paidLeaveDays };
  // Bilgileri silinen kişi yalnız kaydı olan ya da silindiği dönemden önceki aylarda görünür.
  }).filter(({ staff: s, record }) => record || !s.erasedAt || s.erasedAt.slice(0, 10) >= periodStart);

  const totalOvertime = gridData.reduce((acc, row) => acc + (row.figures?.overtimeHours || 0), 0);
  const totalGrand = gridData.reduce((acc, row) => acc + (row.figures?.totalHours || 0), 0);

  const lockedCount = gridData.filter(row => row.record?.isLocked).length;
  const totalGross = gridData.reduce((acc, row) => acc + (row.figures?.grossAmount || 0), 0);
  const totalDue = gridData.reduce((acc, row) => acc + Math.round((row.due ?? 0) * 100), 0) / 100;
  const totalNet = {
    plus: gridData.reduce((acc, row) => acc + Math.round(row.net.plus * 100), 0) / 100,
    minus: gridData.reduce((acc, row) => acc + Math.round(row.net.minus * 100), 0) / 100,
  };

  // Fazla mesai onayı: canlı özet yalnız içinde bulunulan ay için gelir. Fazla mesaisi olan
  // haftalar kişi bazında listelenir; onaysız hafta varsa o kişinin dönemi kapatılamaz.
  const approvalActive = requireOvertimeApproval && selectedMonth === summaryMonth;
  const overtimeWeeksOf = (userId: string) =>
    approvalActive
      ? (summaries.find((x) => x.userId === userId)?.weeks ?? []).filter((w) => w.overtimeHours > 0)
      : [];
  const hasPendingApproval = (userId: string) => overtimeWeeksOf(userId).some((w) => w.approved === false);
  // Süren ay kapatılamaz (API de reddeder): sonraki giriş-çıkışlar bordro dışında kalırdı.
  const periodOpen = periodEnd >= todayIso();
  const isAllLocked = gridData.every(row => row.record?.isLocked);

  async function handleBulkClose() {
    setError(null);
    setSuccess(null);
    setLoading("bulk-close");
    try {
      // Toplu kapanış ucu yok → kilitsiz personel için sırayla gerçek close çağır.
      // Backend her kişiyi gerçek clock verisinden hesaplayıp snapshot dondurur;
      // SAHTE veri ÜRETMEYİZ. Sonra router.refresh ile gerçek kayıtları geri okuruz
      // (optimistic illüzyon yok — ekrandaki saat/brüt DB'den gelir).
      const unlocked = gridData.filter(row => !row.record?.isLocked);
      // Onay bekleyen fazla mesaisi olan kişiler atlanır (backend 400 verirdi).
      const toClose = unlocked.filter(row => !hasPendingApproval(row.staff.id));
      const skipped = unlocked.length - toClose.length;

      if (toClose.length === 0 && skipped > 0) {
        setError(`${skipped} personelin fazla mesaisi onay bekliyor. Önce haftaları onayla.`);
        return;
      }

      if (toClose.length === 0) {
        setSuccess("Bu dönemde kapatılacak kayıt yok, hepsi kapalı.");
        setTimeout(() => setSuccess(null), 3000);
        return;
      }

      // Bir kişinin dönemi kapanamazsa (ör. çıkışı girilmemiş) diğerleri yine kapanır;
      // kapanamayanlar nedeniyle listelenir.
      let closed = 0;
      const failures: string[] = [];
      for (const row of toClose) {
        try {
          await closePeriod({ userId: row.staff.id, from: periodStart, to: periodEnd });
          closed++;
        } catch (err) {
          failures.push(`${row.staff.fullName}: ${err instanceof ApiClientError ? err.message : "dönem kapatılamadı."}`);
        }
      }

      if (failures.length > 0) setError(failures.join("\n"));
      if (closed > 0) setSuccess(
        `${closed} personelin ayı kapandı.` +
          (skipped > 0 ? ` ${skipped} personel fazla mesai onayı bekliyor, atlandı.` : ""),
      );
      router.refresh();
      setTimeout(() => setSuccess(null), 3000);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Toplu dönem kapatılamadı.");
    } finally {
      setLoading(null);
    }
  }

  async function handleApproval(userId: string, weekStart: string, approved: boolean) {
    setError(null);
    setSuccess(null);
    setLoading(`approval-${userId}-${weekStart}`);
    try {
      await setOvertimeApproval(userId, weekStart, approved);
      router.refresh();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Onay kaydedilemedi.");
    } finally {
      setLoading(null);
    }
  }

  async function handleUnlock(id: string) {
    const ok = await confirm({
      title: "Bu kişinin ayı yeniden açılsın mı?",
      description: "Kalemleri ve saatleri yeniden değişebilir. Kimin açtığı kayda geçer.",
      confirmLabel: "Ayı aç",
      tone: "danger",
    });
    if (!ok) return;

    setError(null);
    setSuccess(null);
    setLoading(`unlock-${id}`);
    
    try {
      await unlockRecord(id);
      // Optimistic illüzyon yok: kilidi gerçekten açtıktan sonra DB'den tazele.
      router.refresh();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Ay açılamadı.");
    } finally {
      setLoading(null);
    }
  }

  // Gerçek CSV: backend /records/export ucundan indir. Client-side ÜRETME — brüt/prim
  // hesabı tek kaynaktan (DB snapshot) gelir; backend zaten BOM + InvariantCulture
  // + sadece-kilitli süzgeci uyguluyor (Logo/Mikro/Paraşüt import için).
  async function handleExportCsv() {
    setError(null);
    if (!gridData.some(row => row.record?.isLocked)) {
      setError("Dışa aktarılacak kayıt yok. Önce ayı kapat.");
      return;
    }
    setLoading("export");
    try {
      await exportOvertimeCsv(periodStart, periodEnd);
      setSuccess("Bordro CSV indirildi. Yalnız ayı kapanan personel var.");
      setTimeout(() => setSuccess(null), 3000);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "CSV dışa aktarılamadı.");
    } finally {
      setLoading(null);
    }
  }

  const statusOf = (row: (typeof gridData)[number]) =>
    row.record?.isLocked ? <Badge tone="success" quiet>Kapandı</Badge> : row.figures ? <Badge quiet>Taslak</Badge> : <Badge quiet>Hesaplanmadı</Badge>;

  const opened = gridData.find((row) => row.staff.id === openUser) ?? null;
  const slipOf = (row: (typeof gridData)[number]): Slip => {
    const f = row.figures;
    const hours = {
      normalHours: f?.normalHours ?? 0,
      overtimeHours: f?.overtimeHours ?? 0,
      rate: f?.appliedHourlyRate ?? null,
      multiplier: f?.overtimeMultiplier ?? null,
    };
    const gross = f?.grossAmount ?? null;
    const parts = f && gross !== null ? grossParts(hours, { night: f.nightPremium, weekend: f.weekendPremium, holiday: f.holidayPremium }, gross) : null;
    return {
      userId: row.staff.id,
      name: row.staff.fullName,
      lines: f ? slipLines(hours, parts) : [],
      gross,
      payable: row.due,
      items: row.items,
      paidLeaveDays: row.paidLeaveDays,
      locked: !!row.record?.isLocked,
    };
  };

  const netText = (net: { plus: number; minus: number }) =>
    net.plus || net.minus ? (
      [net.plus ? `+${formatNumber(net.plus)}` : null, net.minus ? `−${formatNumber(net.minus)}` : null].filter(Boolean).join(" / ")
    ) : (
      <span className="text-faint">—</span>
    );

  function open(userId: string) {
    setError(null);
    setSuccess(null);
    setOpenUser(userId);
  }

  return (
    <>
      <PageHeader
        title="Bordro"
        description={`${formatMonthYear(periodStart)} dönemi puantajlarını ${canClose ? "incele, ayı kapat ve dışa aktar" : "incele ve dışa aktar"}.`}
        actions={
          <>
            <Input
              type="month"
              aria-label="Dönem"
              value={selectedMonth}
              onChange={(e) => {
                const v = e.target.value;
                if (!v) return;
                setSelectedMonth(v);
                // Onay özeti seçili ay için sunucuda çekilir.
                startMonth(() => router.replace(`/payroll?month=${v}`));
              }}
              aria-busy={monthPending}
              className="w-40! max-sm:w-auto! max-sm:min-w-40 max-sm:flex-1"
            />
            <Button
              type="button"
              variant="secondary"
              leftIcon={<Download />}
              onClick={handleExportCsv}
              loading={loading === "export"}
              disabled={!gridData.some(r => r.record?.isLocked)}
              title="Yalnız kapanan kayıtları dışa aktarır"
            >
              CSV indir
            </Button>
          </>
        }
      />

      <div className={monthPending ? "space-y-6 opacity-60 transition-opacity" : "space-y-6"} aria-busy={monthPending}>
        {error && !opened && <Alert ref={errorRef} tone="danger" className="whitespace-pre-line" onDismiss={() => setError(null)}>{error}</Alert>}
        {success && <Alert tone="success" onDismiss={() => setSuccess(null)}>{success}</Alert>}
        {!payData && (
          <Alert tone="danger">Avans ve ek ödemeler alınamadı, bu yüzden açık dönemde ödenecek tutar yazılmıyor. Sayfayı yenile.</Alert>
        )}

        {gridData.length > 0 && !isAllLocked && selectedMonth === summaryMonth && (
          <CloseSteps
            key={selectedMonth}
            month={selectedMonth}
            readiness={readiness}
            opensOn={periodOpen ? addDaysIso(periodEnd, 1) : null}
            canClose={canClose}
            closing={loading === "bulk-close"}
            onCloseAll={handleBulkClose}
            canFixHours={canFixHours}
          />
        )}

        <StatGroup className="grid-cols-2 sm:grid-cols-3">
          <StatCard label="Toplam saat" value={formatHours(totalGrand)} hint={`${formatHours(totalOvertime)} fazla mesai`} />
          <StatCard
            label="Ödenecek toplam"
            value={payData ? formatMoney(totalDue) : "—"}
            hint={<span className="whitespace-normal">Brüt + ek ödeme − avans − kesinti. Vergi ve SGK dahil değil.</span>}
            className="max-sm:order-first max-sm:col-span-2"
          />
          <StatCard label="Ayı kapanan" value={`${lockedCount} / ${gridData.length}`} hint="Personel" attention={lockedCount < gridData.length} />
        </StatGroup>

        <Card className="overflow-hidden">
          {gridData.length === 0 ? (
            <EmptyState icon={<Wallet />} title="Personel yok" description="Bordro için önce personel ekle." />
          ) : (
            <Table>
              <THead>
                <TR className="hover:bg-transparent">
                  <TH>Personel</TH>
                  <TH className="max-sm:hidden">Durum</TH>
                  <TH align="right" className="max-sm:px-2 max-[359px]:hidden">Toplam saat</TH>
                  <TH align="right" className="max-sm:hidden">Brüt</TH>
                  <TH align="right" className="max-sm:hidden">Ek ve kesinti</TH>
                  <TH align="right" className="max-sm:pl-2 max-sm:pr-4!">Ödenecek</TH>
                </TR>
              </THead>
              <TBody>
                {gridData.map((row) => {
                  const otWeeks = overtimeWeeksOf(row.staff.id);
                  const f = row.figures;
                  const status = statusOf(row);
                  return (
                  <TR
                    key={row.staff.id}
                    className="cursor-pointer"
                    onClick={(e) => {
                      if (!(e.target as HTMLElement).closest("button, a")) open(row.staff.id);
                    }}
                  >
                    <TD>
                      <div className="flex items-center gap-3">
                        <Avatar name={row.staff.fullName} className="max-sm:hidden" />
                        <div className="min-w-0">
                          <button
                            type="button"
                            aria-haspopup="dialog"
                            onClick={() => open(row.staff.id)}
                            className="min-h-10 rounded-sm text-left font-medium text-ink underline-offset-4 hover:underline desk:min-h-0"
                          >
                            {row.staff.fullName}
                          </button>
                          {/* Telefonda durum adın altında durur. */}
                          <div className="sm:hidden">{status}</div>
                          {otWeeks.length > 0 && (
                            <ul className="mt-1.5 space-y-1">
                              {otWeeks.map((w) => {
                                const busy = loading === `approval-${row.staff.id}-${w.weekStart}`;
                                return (
                                  <li key={w.weekStart} className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
                                    <span className="tabular-nums">
                                      {formatDayShort(w.weekStart)} haftası · {formatHours(w.overtimeHours)} fazla mesai
                                    </span>
                                    {w.approved ? <Badge tone="success">Onaylı</Badge> : <Badge tone="warning">Onay bekliyor</Badge>}
                                    {decidableIds.includes(row.staff.id) && (
                                      <Button
                                        type="button"
                                        size="sm"
                                        variant="ghost"
                                        loading={busy}
                                        disabled={loading !== null}
                                        onClick={() => handleApproval(row.staff.id, w.weekStart, !w.approved)}
                                      >
                                        {w.approved ? "Onayı kaldır" : "Onayla"}
                                      </Button>
                                    )}
                                  </li>
                                );
                              })}
                            </ul>
                          )}
                        </div>
                      </div>
                    </TD>
                    <TD className="max-sm:hidden">{status}</TD>
                    <TD align="right" className="whitespace-nowrap text-ink max-sm:px-2 max-[359px]:hidden">
                      {f ? formatHours(f.totalHours) : <span className="text-faint">—</span>}
                      {!!f?.overtimeHours && <span className="block text-xs text-muted">{formatHours(f.overtimeHours)} fazla mesai</span>}
                    </TD>
                    <TD align="right" className="whitespace-nowrap text-ink-soft max-sm:hidden">
                      {f && f.grossAmount !== null ? (
                        formatMoney(f.grossAmount)
                      ) : f && f.totalHours > 0 ? (
                        <span title="Personele saatlik ücret tanımlanmamış"><Badge tone="warning">Ücret yok</Badge></span>
                      ) : (
                        <span className="text-faint">—</span>
                      )}
                    </TD>
                    <TD align="right" className="whitespace-nowrap text-ink-soft max-sm:hidden">{netText(row.net)}</TD>
                    <TD align="right" className="whitespace-nowrap font-semibold text-ink max-sm:pl-2 max-sm:pr-4!">
                      {row.due !== null ? formatMoney(row.due) : <span className="font-normal text-faint">—</span>}
                      {f && f.grossAmount === null && f.totalHours > 0 && <span className="block text-xs font-normal text-warning-ink sm:hidden">Ücret yok</span>}
                    </TD>
                  </TR>
                  );
                })}
              </TBody>
              <tfoot className="border-t border-line bg-subtle/50">
                <tr>
                  <TD className="font-medium text-ink">Aylık toplam</TD>
                  <TD className="max-sm:hidden" />
                  <TD align="right" className="whitespace-nowrap font-medium text-ink max-sm:px-2 max-[359px]:hidden">{formatHours(totalGrand)}</TD>
                  <TD align="right" className="whitespace-nowrap font-medium text-ink-soft max-sm:hidden">{formatMoney(totalGross)}</TD>
                  <TD align="right" className="whitespace-nowrap font-medium text-ink-soft max-sm:hidden">{netText(totalNet)}</TD>
                  <TD align="right" className="whitespace-nowrap font-semibold text-ink max-sm:pl-2 max-sm:pr-4!">{payData ? formatMoney(totalDue) : "—"}</TD>
                </tr>
              </tfoot>
            </Table>
          )}
        </Card>
      </div>
      {opened && (
        <PaySlipModal
          slip={slipOf(opened)}
          month={selectedMonth}
          monthLabel={formatMonthYear(periodStart)}
          businessName={readiness?.businessName ?? ""}
          status={statusOf(opened)}
          canEdit={canClose && (payData?.canEdit ?? false)}
          unlocking={!!opened.record && loading === `unlock-${opened.record.id}`}
          error={error}
          onUnlock={canClose && opened.record?.isLocked ? () => handleUnlock(opened.record!.id) : null}
          onChanged={() => router.refresh()}
          onClose={() => { setOpenUser(null); setError(null); }}
        />
      )}
      {confirmDialog}
    </>
  );
}
