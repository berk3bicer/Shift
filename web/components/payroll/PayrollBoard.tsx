"use client";

import { useState, useTransition } from "react";
import type { OvertimeRecordDto, OvertimeSummaryDto, StaffDto } from "@/lib/types";
import { closePeriod, setOvertimeApproval, unlockRecord, exportOvertimeCsv, ApiClientError } from "@/lib/api-client";
import { Check, Download, LockOpen, Wallet } from "lucide-react";
import { formatDayShort, formatMonthYear, todayIso } from "@/lib/date";
import { formatHours, formatMoney } from "@/lib/format";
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

// Brüt tutarın içindeki primler (gece, hafta sonu, resmi tatil); hiç yoksa satır çıkmaz.
type Figures = Pick<
  OvertimeSummaryDto,
  "totalHours" | "normalHours" | "overtimeHours" | "nightPremium" | "weekendPremium" | "holidayPremium" | "grossAmount"
>;

function PremiumNote({ record }: { record: Figures }) {
  const parts = [
    ["Gece", record.nightPremium],
    ["Hafta sonu", record.weekendPremium],
    ["Resmi tatil", record.holidayPremium],
  ].filter((p): p is [string, number] => typeof p[1] === "number" && p[1] > 0);
  if (parts.length === 0) return null;
  return (
    <span className="mt-0.5 block text-xs text-muted">
      {parts.map(([label, amount]) => (
        <span key={label} className="block">
          {label} {formatMoney(amount)}
        </span>
      ))}
    </span>
  );
}

export default function PayrollBoard({
  initialRecords,
  staff,
  decidableIds,
  canClose,
  requireOvertimeApproval = false,
  summaries = [],
  summaryMonth = "",
}: {
  initialRecords: OvertimeRecordDto[];
  staff: StaffDto[];
  canClose: boolean; // dönemi yalnız işletme sahibi kapatır ve açar
  decidableIds: string[]; // fazla mesaisini onaylayabildiğim kişiler
  requireOvertimeApproval?: boolean;
  summaries?: OvertimeSummaryDto[];
  summaryMonth?: string;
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
    return { staff: s, record: record || null, figures };
  // Bilgileri silinen kişi yalnız kaydı olan ya da silindiği dönemden önceki aylarda görünür.
  }).filter(({ staff: s, record }) => record || !s.erasedAt || s.erasedAt.slice(0, 10) >= periodStart);

  const totalNormal = gridData.reduce((acc, row) => acc + (row.figures?.normalHours || 0), 0);
  const totalOvertime = gridData.reduce((acc, row) => acc + (row.figures?.overtimeHours || 0), 0);
  const totalGrand = gridData.reduce((acc, row) => acc + (row.figures?.totalHours || 0), 0);

  const lockedCount = gridData.filter(row => row.record?.isLocked).length;
  const totalGross = gridData.reduce((acc, row) => acc + (row.figures?.grossAmount || 0), 0);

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
        setSuccess("Bu dönemde kapatılacak kayıt yok (tümü kilitli).");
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

      if (failures.length > 0) setError(failures.join(" "));
      if (closed > 0) setSuccess(
        `${closed} personelin dönemi gerçek puantajdan hesaplandı ve kilitlendi.` +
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
      title: "Kilit açılsın mı?",
      description: "Kayıt yeniden düzenlenebilir olur. İşlem denetim izine yazılır.",
      confirmLabel: "Kilidi aç",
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
      setError(err instanceof ApiClientError ? err.message : "Kilit açılamadı.");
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
      setError("Dışa aktarılacak kilitli bordro kaydı bulunmuyor.");
      return;
    }
    setLoading("export");
    try {
      await exportOvertimeCsv(periodStart, periodEnd);
      setSuccess("Bordro CSV indirildi (kilitli kayıtlar).");
      setTimeout(() => setSuccess(null), 3000);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "CSV dışa aktarılamadı.");
    } finally {
      setLoading(null);
    }
  }

  // Eylem sütunu boşsa hiç çizilmez, rakamlar kartın sağ kenarında biter.
  const hasActions = gridData.some(
    (r) => (canClose && r.record?.isLocked) || (!r.record?.isLocked && overtimeWeeksOf(r.staff.id).some((w) => w.approved === false)),
  );

  return (
    <>
      <PageHeader
        title="Bordro"
        description={`${formatMonthYear(periodStart)} dönemi puantajlarını ${canClose ? "incele, onayla ve dışa aktar" : "incele ve dışa aktar"}.`}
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
              title="Yalnız onaylanan kayıtları dışa aktarır"
            >
              CSV indir
            </Button>
            {canClose && (
              <Button
                type="button"
                variant="success"
                className="max-sm:w-full"
                leftIcon={<Check />}
                onClick={handleBulkClose}
                loading={loading === "bulk-close"}
                disabled={isAllLocked || periodOpen}
                title={periodOpen ? "Dönem bitince onaylanabilir" : undefined}
              >
                {isAllLocked ? "Tümü onaylandı" : "Tümünü onayla"}
              </Button>
            )}
          </>
        }
      />

      <div className="space-y-6">
        {error && <Alert ref={errorRef} tone="danger" onDismiss={() => setError(null)}>{error}</Alert>}
        {success && <Alert tone="success" onDismiss={() => setSuccess(null)}>{success}</Alert>}
        {canClose && periodOpen && !isAllLocked && (
          <Alert tone="info">
            Rakamlar şu ana kadarki puantajdan, taslak. Bu dönem {formatDayShort(periodEnd)} günü bitiyor, onay ondan sonra açılır.
          </Alert>
        )}

        <StatGroup className="grid-cols-2 sm:grid-cols-3">
          <StatCard label="Toplam saat" value={formatHours(totalGrand)} hint={`${formatHours(totalOvertime)} fazla mesai`} />
          <StatCard label="Toplam tutar" value={formatMoney(totalGross)} hint={lockedCount < gridData.length ? "Brüt, onaylanana kadar taslak" : "Brüt, ücreti tanımlı personel"} className="max-sm:order-first max-sm:col-span-2" />
          <StatCard label="Onaylanan" value={`${lockedCount} / ${gridData.length}`} hint="Personel" attention={lockedCount < gridData.length} />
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
                  <TH align="right" className="max-sm:hidden">Normal</TH>
                  <TH align="right" className="max-sm:hidden">Fazla mesai</TH>
                  <TH align="right" className="max-sm:px-2 max-[359px]:hidden">Toplam</TH>
                  <TH align="right" className="max-sm:pl-2 max-sm:pr-4!">Brüt tutar</TH>
                  {hasActions && <TH align="right" className="max-sm:hidden"><span className="sr-only">Eylemler</span></TH>}
                </TR>
              </THead>
              <TBody>
                {gridData.map((row) => {
                  const otWeeks = overtimeWeeksOf(row.staff.id);
                  const pending = otWeeks.some((w) => w.approved === false);
                  const f = row.figures;
                  const status = row.record?.isLocked ? (
                    <Badge tone="success" quiet>Onaylandı</Badge>
                  ) : f ? (
                    <Badge quiet>Taslak</Badge>
                  ) : (
                    <Badge quiet>Hesaplanmadı</Badge>
                  );
                  const unlock = canClose && row.record?.isLocked && (
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          leftIcon={<LockOpen />}
                          onClick={() => handleUnlock(row.record!.id)}
                          loading={loading === `unlock-${row.record.id}`}
                          disabled={loading !== null}
                        >
                          Kilidi aç
                        </Button>
                  );
                  return (
                  <TR key={row.staff.id}>
                    <TD>
                      <div className="flex items-center gap-3">
                        <Avatar name={row.staff.fullName} className="max-sm:hidden" />
                        <div className="min-w-0">
                          <span className="font-medium text-ink">{row.staff.fullName}</span>
                          {/* Telefonda durum ve kilit adın altında, saatlerin dökümü toplamın altında durur. */}
                          <div className="mt-0.5 sm:hidden">{status}</div>
                          {unlock && <div className="mt-1.5 sm:hidden">{unlock}</div>}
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
                    <TD className="max-sm:hidden">
                      {status}
                    </TD>
                    <TD align="right" className="text-ink-soft max-sm:hidden whitespace-nowrap max-sm:px-2">
                      {f ? formatHours(f.normalHours) : <span className="text-faint">—</span>}
                    </TD>
                    <TD align="right" className="text-ink-soft max-sm:hidden whitespace-nowrap max-sm:px-2">
                      {f ? formatHours(f.overtimeHours) : <span className="text-faint">—</span>}
                    </TD>
                    <TD align="right" className="font-medium text-ink whitespace-nowrap max-sm:px-2 max-[359px]:hidden">
                      {f ? formatHours(f.totalHours) : <span className="text-faint">—</span>}
                      {!!f?.overtimeHours && (
                        <span className="block text-xs font-normal text-muted sm:hidden">{formatHours(f.overtimeHours)} mesai</span>
                      )}
                    </TD>
                    <TD align="right" className="text-ink whitespace-nowrap max-sm:pl-2 max-sm:pr-4!">
                      {f && (f.grossAmount !== null || f.totalHours > 0) ? (
                        f.grossAmount !== null ? (
                          <>
                            {formatMoney(f.grossAmount)}
                            <span className="block text-xs text-muted min-[360px]:hidden">{formatHours(f.totalHours)}</span>
                            <PremiumNote record={f} />
                          </>
                        ) : (
                          <span title="Personele saatlik ücret tanımlanmamış">
                            <Badge tone="warning">Ücret yok</Badge>
                          </span>
                        )
                      ) : (
                        <span className="text-faint">—</span>
                      )}
                    </TD>
                    {hasActions && <TD align="right" className="max-sm:hidden">
                      {!row.record?.isLocked && pending && (
                        <span className="text-xs text-muted">Fazla mesai onay bekliyor</span>
                      )}
                      {unlock}
                    </TD>}
                  </TR>
                  );
                })}
              </TBody>
              <tfoot className="border-t border-line bg-subtle/50">
                <tr>
                  <TD className="font-medium text-ink">Aylık toplam</TD>
                  <TD className="max-sm:hidden" />
                  <TD align="right" className="font-medium text-ink-soft max-sm:hidden whitespace-nowrap max-sm:px-2">{formatHours(totalNormal)}</TD>
                  <TD align="right" className="font-medium text-ink-soft max-sm:hidden whitespace-nowrap max-sm:px-2">{formatHours(totalOvertime)}</TD>
                  <TD align="right" className="font-semibold text-ink whitespace-nowrap max-sm:px-2 max-[359px]:hidden">{formatHours(totalGrand)}</TD>
                  <TD align="right" className="font-semibold text-ink whitespace-nowrap max-sm:pl-2 max-sm:pr-4!">{formatMoney(totalGross)}</TD>
                  {hasActions && <TD className="max-sm:hidden" />}
                </tr>
              </tfoot>
            </Table>
          )}
        </Card>
      </div>
      {confirmDialog}
    </>
  );
}
