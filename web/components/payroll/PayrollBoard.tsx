"use client";

import { useState } from "react";
import type { OvertimeRecordDto, StaffDto } from "@/lib/types";
import { closePeriod, unlockRecord, exportOvertimeCsv, ApiClientError } from "@/lib/api-client";
import { Check, Download, LockOpen, Wallet } from "lucide-react";
import { formatMonthYear, todayIso } from "@/lib/date";
import { formatHours, formatMoney } from "@/lib/format";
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
  Table,
  TBody,
  TD,
  TH,
  THead,
  TR,
  useConfirm,
} from "@/components/ui";
import { useRouter } from "next/navigation";

export default function PayrollBoard({
  initialRecords,
  staff,
}: {
  initialRecords: OvertimeRecordDto[];
  staff: StaffDto[];
}) {
  const router = useRouter();
  const { confirm, confirmDialog } = useConfirm();
  // records prop'tan DOĞRUDAN okunur (useState DEĞİL): router.refresh sonrası server
  // bileşeni yeni initialRecords ile yeniden render eder; useState(initialRecords) ilk
  // mount'tan sonra güncellenmez → bayatlardı. Kaynak tek: DB → prop.
  const records = initialRecords;

  // İçinde bulunulan ay "yyyy-MM" (İstanbul saati). Seçiciyle değiştirilebilir.
  const [selectedMonth, setSelectedMonth] = useState<string>(() => todayIso().slice(0, 7));
  
  const [loading, setLoading] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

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
    return {
      staff: s,
      record: record || null
    };
  });

  // Calculate totals for the summary footer
  const totalNormal = gridData.reduce((acc, row) => acc + (row.record?.normalHours || 0), 0);
  const totalOvertime = gridData.reduce((acc, row) => acc + (row.record?.overtimeHours || 0), 0);
  const totalGrand = gridData.reduce((acc, row) => acc + (row.record?.totalHours || 0), 0);

  const lockedCount = gridData.filter(row => row.record?.isLocked).length;
  const totalGross = gridData.reduce((acc, row) => acc + (row.record?.grossAmount || 0), 0);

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
      const toClose = gridData.filter(row => !row.record?.isLocked);

      if (toClose.length === 0) {
        setSuccess("Bu dönemde kapatılacak kayıt yok (tümü kilitli).");
        setTimeout(() => setSuccess(null), 3000);
        return;
      }

      let closed = 0;
      for (const row of toClose) {
        await closePeriod({
          userId: row.staff.id,
          from: periodStart,
          to: periodEnd,
        });
        closed++;
      }

      setSuccess(`${closed} personelin dönemi gerçek puantajdan hesaplandı ve kilitlendi.`);
      router.refresh();
      setTimeout(() => setSuccess(null), 3000);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Toplu dönem kapatılamadı.");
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

  return (
    <>
      <PageHeader
        title="Bordro"
        description={`${formatMonthYear(periodStart)} dönemi puantajlarını incele, onayla ve dışa aktar.`}
        actions={
          <>
            <Input
              type="month"
              aria-label="Dönem"
              value={selectedMonth}
              onChange={(e) => e.target.value && setSelectedMonth(e.target.value)}
              className="w-40!"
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
            <Button
              type="button"
              variant="success"
              leftIcon={<Check />}
              onClick={handleBulkClose}
              loading={loading === "bulk-close"}
              disabled={isAllLocked}
            >
              {isAllLocked ? "Tümü onaylandı" : "Tümünü onayla"}
            </Button>
          </>
        }
      />

      <div className="space-y-6">
        {error && <Alert tone="danger" onDismiss={() => setError(null)}>{error}</Alert>}
        {success && <Alert tone="success" onDismiss={() => setSuccess(null)}>{success}</Alert>}

        <div className="grid gap-4 sm:grid-cols-3">
          <StatCard label="Toplam saat" value={formatHours(totalGrand)} hint={`${formatHours(totalOvertime)} fazla mesai`} />
          <StatCard label="Toplam tutar" value={formatMoney(totalGross)} hint="Brüt, ücreti tanımlı personel" />
          <StatCard label="Onaylanan" value={`${lockedCount} / ${gridData.length}`} hint="Personel" attention={lockedCount < gridData.length} />
        </div>

        <Card className="overflow-hidden">
          {gridData.length === 0 ? (
            <EmptyState icon={<Wallet />} title="Personel yok" description="Bordro için önce personel ekle." />
          ) : (
            <Table>
              <THead>
                <TR className="hover:bg-transparent">
                  <TH>Personel</TH>
                  <TH align="right">Normal</TH>
                  <TH align="right">Fazla mesai</TH>
                  <TH align="right">Toplam</TH>
                  <TH align="right">Brüt tutar</TH>
                  <TH>Durum</TH>
                  <TH align="right"><span className="sr-only">Eylemler</span></TH>
                </TR>
              </THead>
              <TBody>
                {gridData.map((row) => (
                  <TR key={row.staff.id}>
                    <TD>
                      <div className="flex items-center gap-3">
                        <Avatar name={row.staff.fullName} />
                        <span className="font-medium text-ink">{row.staff.fullName}</span>
                      </div>
                    </TD>
                    <TD align="right" className="text-ink-soft">
                      {row.record ? formatHours(row.record.normalHours) : <span className="text-faint">—</span>}
                    </TD>
                    <TD align="right" className="text-ink-soft">
                      {row.record ? formatHours(row.record.overtimeHours) : <span className="text-faint">—</span>}
                    </TD>
                    <TD align="right" className="font-medium text-ink">
                      {row.record ? formatHours(row.record.totalHours) : <span className="text-faint">—</span>}
                    </TD>
                    <TD align="right" className="text-ink">
                      {row.record ? (
                        row.record.grossAmount !== null ? (
                          formatMoney(row.record.grossAmount)
                        ) : (
                          <span title="Personele saatlik ücret tanımlanmamış">
                            <Badge tone="warning">Ücret yok</Badge>
                          </span>
                        )
                      ) : (
                        <span className="text-faint">—</span>
                      )}
                    </TD>
                    <TD>
                      {!row.record ? (
                        <Badge tone="neutral">Hesaplanmadı</Badge>
                      ) : row.record.isLocked ? (
                        <Badge tone="success" dot>Onaylandı</Badge>
                      ) : (
                        <Badge tone="neutral" dot>Taslak</Badge>
                      )}
                    </TD>
                    <TD align="right">
                      {row.record?.isLocked && (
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
                      )}
                    </TD>
                  </TR>
                ))}
              </TBody>
              <tfoot className="border-t border-line bg-subtle/70">
                <tr>
                  <TD className="font-medium text-ink">Aylık toplam</TD>
                  <TD align="right" className="font-medium text-ink-soft">{formatHours(totalNormal)}</TD>
                  <TD align="right" className="font-medium text-ink-soft">{formatHours(totalOvertime)}</TD>
                  <TD align="right" className="font-semibold text-ink">{formatHours(totalGrand)}</TD>
                  <TD align="right" className="font-semibold text-ink">{formatMoney(totalGross)}</TD>
                  <TD />
                  <TD />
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
