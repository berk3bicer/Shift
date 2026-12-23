"use client";

import { useState } from "react";
import type { OvertimeSettingsDto, TimeClockDto } from "@/lib/types";
import { approveTimeClock, clockIn, clockOut, scanClock, ApiClientError } from "@/lib/api-client";
import { ChevronLeft, ChevronRight, LogIn, LogOut, Clock, QrCode, ScanQrCode, ShieldCheck } from "lucide-react";
import ClockQrModal from "./ClockQrModal";
import ClockScanner from "./ClockScanner";
import CorrectTimeClockModal from "./CorrectTimeClockModal";
import { useRouter } from "next/navigation";
import {
  Alert,
  Avatar,
  Badge,
  Button,
  ButtonLink,
  Card,
  EmptyState,
  PageHeader,
  PeriodLabel,
  PeriodNav,
  SegmentedControl,
  Table,
  TBody,
  TD,
  TH,
  THead,
  TR,
} from "@/components/ui";
import { formatDayShort, formatMonthYear, formatTime, thisMondayIso, todayIso } from "@/lib/date";
import { shiftMonth } from "@/lib/hours";
import { formatDuration } from "@/lib/format";
import type { ClockQrCode } from "@/lib/clock-qr";

const hrefFor = (month: string) => `/timeclock?month=${month}`;

type Period = "today" | "week" | "month";

// Puantaj (yönetici görünümü). Listede şubenin seçilen aydaki kayıtları. Giriş/Çıkış butonu
// GİRİŞ YAPAN KULLANICIYI (token, meId) damgalar — backend clock-in token-user'dır.
// Personel şubedeki dönen QR'ı (20 sn'de bir değişir) telefonuyla okutarak giriş-çıkış yapar;
// "QR kodunu göster" bu ekranı açar. Ayarlarda "yalnız QR" açıksa panel düğmeleri kapanır.
// Ücret: tolerans içindeki gecikme kesilmez; toleransı aşan ama haberin olan gecikmeyi
// satırdan onaylayıp kesintiyi kaldırırsın (gerçek saatler değişmez).
export default function TimeClockBoard({
  initialClocks,
  branchId,
  branchName,
  meId,
  decidableIds,
  settings,
  month,
  isCurrent,
  openQr = false,
}: {
  month: string; // yyyy-MM, gösterilen ay
  isCurrent: boolean;
  openQr?: boolean; // Başlangıç kartından gelince QR açık başlar
  initialClocks: TimeClockDto[];
  branchId: string;
  branchName: string;
  meId: string;
  decidableIds: string[]; // kaydını onaylayıp düzeltebildiğim kişiler
  settings: OvertimeSettingsDto;
}) {
  const router = useRouter();
  const clocks = initialClocks;
  const [qrOpen, setQrOpen] = useState(openQr);
  const [scanning, setScanning] = useState(false);
  const [correcting, setCorrecting] = useState<TimeClockDto | null>(null);
  const [approvingId, setApprovingId] = useState<string | null>(null);
  const [loading, setLoading] = useState<"in" | "out" | "scan" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [period, setPeriod] = useState<Period>("month");

  // Dönem süzgeci: giriş saatinin günü (duvar saati) üzerinden.
  const today = todayIso();
  const monday = thisMondayIso();
  const inPeriod = (c: TimeClockDto, p: Period) => {
    const day = c.checkInTime.slice(0, 10);
    if (p === "today") return day === today;
    if (p === "week") return day >= monday && day <= today;
    // Çıkışı unutulmuş eski kayıt düzeltilene kadar içinde bulunulan ayda da görünür.
    return day.slice(0, 7) === month || (isCurrent && c.checkOutTime === null);
  };
  const visible = clocks.filter((c) => inPeriod(c, period));
  const totalMinutes = visible.reduce((sum, c) => sum + (c.workedMinutes ?? 0), 0);
  const insideCount = visible.filter((c) => c.checkOutTime === null).length;
  const lateCount = visible.filter((c) => c.isLate).length;

  // Giriş yapan kullanıcının açık kaydı (token user = meId).
  const myOpenRecord = clocks.find((c) => c.userId === meId && c.checkOutTime === null);

  async function handleClockIn() {
    setError(null);
    setLoading("in");
    try {
      await clockIn(branchId, 2); // Manual: QR zorunluysa backend reddeder
      router.refresh(); // gerçek DB'den tazele (sahte optimistic değil)
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Giriş yapılamadı.");
    } finally {
      setLoading(null);
    }
  }

  // Geç giriş / erken çıkış onayı: tolerans aşıldıysa ücret vardiya saatine tamamlanır.
  async function handleApprove(c: TimeClockDto, patch: { lateApproved?: boolean; earlyLeaveApproved?: boolean }) {
    setError(null);
    setApprovingId(c.id);
    try {
      await approveTimeClock(c.id, {
        lateApproved: patch.lateApproved ?? c.lateApproved,
        earlyLeaveApproved: patch.earlyLeaveApproved ?? c.earlyLeaveApproved,
      });
      router.refresh();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Onay kaydedilemedi.");
    } finally {
      setApprovingId(null);
    }
  }

  async function handleScan(code: ClockQrCode) {
    setScanning(false);
    setError(null);
    setLoading("scan");
    try {
      await scanClock(code.branchId, code.token);
      router.refresh();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "QR okutulamadı.");
    } finally {
      setLoading(null);
    }
  }

  async function handleClockOut() {
    setError(null);
    setLoading("out");
    try {
      await clockOut();
      router.refresh();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Çıkış yapılamadı.");
    } finally {
      setLoading(null);
    }
  }

  return (
    <>
      <PageHeader
        title="Puantaj"
        description={settings.requireQrClock ? "Ekibin giriş-çıkış kayıtları. Giriş ve çıkış yalnızca şubedeki QR ile yapılır." : "Ekibin giriş-çıkış kayıtları. Giriş ve Çıkış düğmeleri kendi mesaini kaydeder."}
        actions={
          <>
            <Button type="button" variant="secondary" leftIcon={<QrCode />} onClick={() => setQrOpen(true)}>
              QR kodunu göster
            </Button>
            {settings.requireQrClock ? (
              // Yöneticinin kendi girişi: telefonla okutulur, bilgisayarda işe yaramaz.
              <Button type="button" className="lg:hidden!" leftIcon={<ScanQrCode />} onClick={() => setScanning(true)} loading={loading === "scan"}>
                QR okut
              </Button>
            ) : (
              // Telefonda ilk satırda yan yana dururlar.
              <div className="flex gap-2 max-sm:order-first max-sm:w-full max-sm:*:flex-1">
                <Button
                  type="button"
                  variant="success"
                  leftIcon={<LogIn />}
                  onClick={handleClockIn}
                  loading={loading === "in"}
                  disabled={!!myOpenRecord || loading !== null}
                >
                  Giriş yap
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  leftIcon={<LogOut />}
                  onClick={handleClockOut}
                  loading={loading === "out"}
                  disabled={!myOpenRecord || loading !== null}
                >
                  Çıkış yap
                </Button>
              </div>
            )}
          </>
        }
      >
        <div className="flex flex-wrap items-center gap-3">
          <PeriodNav label="Ay" className="max-sm:w-full max-sm:justify-between">
            <ButtonLink href={hrefFor(shiftMonth(month, -1))} variant="ghost" iconOnly aria-label="Önceki ay" title="Önceki ay">
              <ChevronLeft />
            </ButtonLink>
            <PeriodLabel>{formatMonthYear(`${month}-01`)}</PeriodLabel>
            {isCurrent ? (
              <span className="size-10 desk:size-9" />
            ) : (
              <ButtonLink href={hrefFor(shiftMonth(month, 1))} variant="ghost" iconOnly aria-label="Sonraki ay" title="Sonraki ay">
                <ChevronRight />
              </ButtonLink>
            )}
          </PeriodNav>
          {isCurrent && clocks.length > 0 && (
            <SegmentedControl<Period>
              label="Dönem"
              value={period}
              onChange={setPeriod}
              options={(
                [
                  ["today", "Bugün"],
                  ["week", "Bu hafta"],
                  ["month", "Bu ay"],
                ] as const
              ).map(([value, label]) => ({ value, label, count: clocks.filter((c) => inPeriod(c, value)).length }))}
            />
          )}
        </div>
      </PageHeader>

      <div className="space-y-4">
        {error && (
          <Alert tone="danger" title="İşlem yapılamadı" onDismiss={() => setError(null)}>
            {error}
          </Alert>
        )}

        {clocks.length === 0 ? (
          <EmptyState
            bordered
            icon={<Clock />}
            title={`${formatMonthYear(`${month}-01`)} için kayıt yok`}
            description="Ekip giriş ve çıkış yaptıkça kayıtlar burada toplanır."
            action={<ButtonLink href={hrefFor(shiftMonth(month, -1))} variant="secondary">Önceki aya bak</ButtonLink>}
          />
        ) : visible.length === 0 ? (
          <EmptyState
            bordered
            icon={<Clock />}
            title="Bu dönemde kayıt yok"
            description="Daha eski kayıtlar için ay okunu kullan."
            action={
              period === "month" ? undefined : (
                <Button type="button" variant="secondary" onClick={() => setPeriod("month")}>
                  Ayın tamamını göster
                </Button>
              )
            }
          />
        ) : (
          <Card className="overflow-hidden">
            <p className="flex flex-wrap gap-x-6 gap-y-1 border-b border-line px-5 py-3.5 text-[13px] text-muted">
              <span>
                Toplam süre <strong className="font-semibold tabular-nums text-ink">{formatDuration(totalMinutes)}</strong>
              </span>
              <span>
                İçeride <strong className="font-semibold tabular-nums text-ink">{insideCount}</strong>
              </span>
              <span>
                Geç giriş <strong className="font-semibold tabular-nums text-ink">{lateCount}</strong>
              </span>
            </p>
            <Table className="min-w-[52rem] whitespace-nowrap">
              <THead>
                <TR className="hover:bg-transparent">
                  <TH>Personel</TH>
                  <TH>Tarih</TH>
                  <TH>Giriş</TH>
                  <TH>Çıkış</TH>
                  <TH>Yöntem</TH>
                  <TH align="right">Süre</TH>
                  <TH align="right">Ücrete esas</TH>
                  <TH>Durum</TH>
                </TR>
              </THead>
              <TBody>
                {visible.map((clock) => (
                  <TR key={clock.id}>
                    <TD>
                      <div className="flex items-center gap-2.5">
                        <Avatar name={clock.userFullName} size="sm" />
                        <span className="font-medium text-ink">{clock.userFullName}</span>
                      </div>
                    </TD>
                    <TD className="text-muted">{formatDayShort(clock.checkInTime)}</TD>
                    <TD className="tabular-nums">{formatTime(clock.checkInTime)}</TD>
                    <TD className="tabular-nums">{clock.checkOutTime ? formatTime(clock.checkOutTime) : "—"}</TD>
                    <TD className="text-xs text-muted">{clock.method || "—"}</TD>
                    <TD align="right" className="text-muted">
                      {clock.workedMinutes != null ? formatDuration(clock.workedMinutes) : "—"}
                    </TD>
                    <TD align="right" className="text-muted">
                      {clock.paidMinutes != null ? (
                        <span className={clock.workedMinutes != null && Math.round(clock.paidMinutes) !== Math.round(clock.workedMinutes) ? "font-medium text-ink" : undefined}>
                          {formatDuration(clock.paidMinutes)}
                        </span>
                      ) : (
                        "—"
                      )}
                      {clock.breakMinutes > 0 && (
                        <span className="block text-xs font-normal text-muted">−{clock.breakMinutes} dk mola</span>
                      )}
                    </TD>
                    <TD>
                      <div className="flex items-center gap-1.5">
                        {clock.checkOutTime ? (
                          <Badge quiet>Tamamlandı</Badge>
                        ) : (
                          <Badge tone="warning" dot>
                            İçeride
                          </Badge>
                        )}
                        {clock.corrected && (
                          <Badge tone="info">
                            Düzeltildi
                          </Badge>
                        )}
                        {clock.isLate && <Badge tone="danger">Geç kaldı</Badge>}
                        {clock.lateApproved && <Badge tone="success">Geç giriş onaylı</Badge>}
                        {clock.earlyLeaveApproved && <Badge tone="success">Erken çıkış onaylı</Badge>}
                        {decidableIds.includes(clock.userId) && clock.checkOutTime && clock.scheduledStart && clock.scheduledEnd && (() => {
                          const lateMin = (Date.parse(clock.checkInTime) - Date.parse(clock.scheduledStart)) / 60000;
                          const earlyMin = (Date.parse(clock.scheduledEnd) - Date.parse(clock.checkOutTime)) / 60000;
                          const needLate = !clock.lateApproved && lateMin > settings.lateGraceMinutes;
                          const needEarly = !clock.earlyLeaveApproved && earlyMin > settings.earlyLeaveGraceMinutes;
                          if (!needLate && !needEarly && !clock.lateApproved && !clock.earlyLeaveApproved) return null;
                          const busy = approvingId === clock.id;
                          return (
                            <>
                              {needLate && (
                                <Button type="button" size="sm" variant="ghost" leftIcon={<ShieldCheck />} disabled={busy}
                                  onClick={() => handleApprove(clock, { lateApproved: true })}>
                                  Geç girişi onayla
                                </Button>
                              )}
                              {needEarly && (
                                <Button type="button" size="sm" variant="ghost" leftIcon={<ShieldCheck />} disabled={busy}
                                  onClick={() => handleApprove(clock, { earlyLeaveApproved: true })}>
                                  Erken çıkışı onayla
                                </Button>
                              )}
                              {(clock.lateApproved || clock.earlyLeaveApproved) && (
                                <Button type="button" size="sm" variant="ghost" disabled={busy}
                                  onClick={() => handleApprove(clock, { lateApproved: false, earlyLeaveApproved: false })}>
                                  Onayı kaldır
                                </Button>
                              )}
                            </>
                          );
                        })()}
                        {decidableIds.includes(clock.userId) && (
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            className="ml-auto text-faint! group-hover/row:text-muted! hover:text-ink! lg:-mr-2.5"
                            onClick={() => setCorrecting(clock)}
                          >
                            Saati düzelt
                          </Button>
                        )}
                      </div>
                      {clock.corrected && (
                        <p className="mt-1 max-w-72 truncate text-xs text-muted">
                          Orijinal {formatTime(clock.originalCheckInTime ?? clock.checkInTime)}–
                          {clock.originalCheckOutTime ? formatTime(clock.originalCheckOutTime) : "—"}
                          {clock.correctionNote ? `: ${clock.correctionNote}` : ""}
                        </p>
                      )}
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          </Card>
        )}
      </div>
      {correcting && <CorrectTimeClockModal clock={correcting} onClose={() => setCorrecting(null)} />}
      {scanning && <ClockScanner onScan={handleScan} onClose={() => setScanning(false)} />}
      {qrOpen && <ClockQrModal branchId={branchId} branchName={branchName} onClose={() => { setQrOpen(false); if (openQr) router.replace("/timeclock"); }} />}
    </>
  );
}
