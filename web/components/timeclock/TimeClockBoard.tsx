"use client";

import Link from "next/link";
import { useState } from "react";
import type { ClockRuleDto, OvertimeSettingsDto, TimeClockDto } from "@/lib/types";
import { approveTimeClock, decideClockRequest, ApiClientError } from "@/lib/api-client";
import { ChevronLeft, ChevronRight, CircleHelp, Clock, Pencil, Plus, QrCode, ScanQrCode, ShieldCheck } from "lucide-react";
import AddTimeClockModal from "./AddTimeClockModal";
import ClockQrModal from "./ClockQrModal";
import ClockRequests, { RejectModal } from "./ClockRequests";
import ClockScanner from "./ClockScanner";
import CorrectTimeClockModal from "./CorrectTimeClockModal";
import NoCodeModal from "./NoCodeModal";
import ChoiceModal from "./ChoiceModal";
import { BreakTypeModal } from "./BreakTypes";
import ClockButtons, { WithdrawButton } from "./ClockButtons";
import { useClockActions } from "./useClockActions";
import { useRouter } from "next/navigation";
import {
  ActionMenu,
  Alert,
  Avatar,
  Badge,
  Button,
  ButtonLink,
  Card,
  EmptyState,
  IconButton,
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
import { useReveal } from "@/lib/use-reveal";
import { approvalNote, breakLine, buttonsFor, clockState, currentBreak, pendingItems, qrLabel, restingText, startedBreaks } from "@/lib/clock-state";
import { useRefreshEvery } from "@/lib/use-refresh-every";
import { useWallClock } from "@/lib/use-wall-clock";
import { clockSource, isPendingClock, lateLeaveMinutes } from "@/lib/clock-source";

const hrefFor = (month: string) => `/timeclock?month=${month}`;

type Period = "today" | "week" | "month";

// Puantaj (yönetici görünümü). Listede şubenin seçilen aydaki kayıtları. Giriş/Çıkış butonu
// GİRİŞ YAPAN KULLANICIYI (token, meId) damgalar — backend clock-in token-user'dır.
// Personel şubedeki dönen QR'ı (10 sn'de bir değişir) telefonuyla okutarak giriş-çıkış yapar;
// "QR kodunu göster" bu ekranı açar. Ayarlarda "yalnız QR" açıksa panel düğmeleri kapanır; kodu
// okutamayanın girişi "Onay bekleyenler" kartına düşer, hiç giremeyeni yönetici "Kayıt ekle" ile yazar.
// Ücret: tolerans içindeki gecikme kesilmez; toleransı aşan ama haberin olan gecikmeyi
// satırdan onaylayıp kesintiyi kaldırırsın (gerçek saatler değişmez).
export default function TimeClockBoard({
  initialClocks,
  branchId,
  branchName,
  meId,
  decidableIds,
  addable,
  settings,
  rule,
  month,
  isCurrent,
  openQr = false,
  noScreen = false,
}: {
  month: string; // yyyy-MM, gösterilen ay
  isCurrent: boolean;
  openQr?: boolean; // Başlangıç kartından gelince QR açık başlar
  noScreen?: boolean; // yalnız QR geçerli ama şubede kodu gösteren cihaz yok
  initialClocks: TimeClockDto[];
  branchId: string;
  branchName: string;
  meId: string;
  decidableIds: string[]; // kaydını onaylayıp düzeltebildiğim kişiler
  addable: { id: string; fullName: string }[] | null; // elle kayıt ekleyebildiğim kişiler; null: puantaj düzeltme yetkim yok
  settings: OvertimeSettingsDto;
  rule: ClockRuleDto;
}) {
  const router = useRouter();
  const clocks = initialClocks;
  const [qrOpen, setQrOpen] = useState(openQr);
  const [scanning, setScanning] = useState(false);
  const [correcting, setCorrecting] = useState<{ clock: TimeClockDto; breaks: boolean } | null>(null);
  const [cutting, setCutting] = useState<TimeClockDto | null>(null); // onaylı geç çıkış reddediliyor
  const [adding, setAdding] = useState(false);
  const [noCode, setNoCode] = useState(false);
  const [approvingId, setApprovingId] = useState<string | null>(null);
  const own = useClockActions(branchId, rule.breakTypes);
  const [error, setError] = useState<string | null>(null);
  const shownError = error ?? (own.choice || own.picking ? null : own.error);
  const errorRef = useReveal(shownError);
  useRefreshEvery(20_000);
  const [period, setPeriod] = useState<Period>("month");

  // Dönem süzgeci: giriş saatinin günü (duvar saati) üzerinden.
  const today = todayIso();
  const monday = thisMondayIso();
  const inPeriod = (c: TimeClockDto, p: Period) => {
    const day = c.checkInTime.slice(0, 10);
    if (p === "today") return day === today;
    if (p === "week") return day >= monday && day <= today;
    // Çıkışı unutulmuş ya da karar bekleyen eski kayıt sonuçlanana kadar içinde bulunulan ayda da görünür.
    return day.slice(0, 7) === month || (isCurrent && !c.rejected && (c.checkOutTime === null || isPendingClock(c) || c.breaks.some((b) => b.endPending)));
  };
  const visible = clocks.filter((c) => inPeriod(c, period));
  // Reddedilen giriş listede durur, hiçbir sayıya girmez.
  const counted = visible.filter((c) => !c.rejected);
  const totalMinutes = counted.reduce((sum, c) => sum + (c.workedMinutes ?? 0), 0);
  const insideCount = counted.filter((c) => c.checkOutTime === null).length;
  const restingCount = counted.filter((c) => c.checkOutTime === null && clockState(c) === "break").length;
  const lateCount = counted.filter((c) => c.isLate).length;
  // Karar bekleyenler dönem süzgecinden bağımsız durur.
  const requests = pendingItems(clocks).filter((i) => decidableIds.includes(i.clock.userId));

  // Giriş yapan kullanıcının açık kaydı (token user = meId). Düğmeleri personel ekranıyla aynı kuraldan.
  const myState = clockState(clocks.find((c) => c.userId === meId && c.checkOutTime === null && !c.rejected));
  const myActions = rule.requireQr ? [] : buttonsFor(myState, rule.trackBreaks);
  const note = myActions.length > 0 ? approvalNote(myActions, rule.needsApproval, rule.breakNeedsApproval) : null;

  // Geç giriş / erken çıkış onayı: tolerans aşıldıysa ücret vardiya saatine tamamlanır.
  const handleApprove = (c: TimeClockDto, patch: { lateApproved?: boolean; earlyLeaveApproved?: boolean }) =>
    decide(c, () => approveTimeClock(c.id, {
      lateApproved: patch.lateApproved ?? c.lateApproved,
      earlyLeaveApproved: patch.earlyLeaveApproved ?? c.earlyLeaveApproved,
    }));

  async function decide(c: TimeClockDto, save: () => Promise<void>) {
    setError(null);
    setApprovingId(c.id);
    try {
      await save();
      router.refresh();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Onay kaydedilemedi.");
    } finally {
      setApprovingId(null);
    }
  }

  function row(clock: TimeClockDto) {
    const fixable = decidableIds.includes(clock.userId) && !clock.rejected;
    const busy = approvingId === clock.id;
    const day = formatDayShort(clock.checkInTime);
    const hours = clock.rejected && !clock.checkOutTime
      ? formatTime(clock.checkInTime)
      : `${formatTime(clock.checkInTime)} – ${clock.checkOutTime ? formatTime(clock.checkOutTime) : "…"}`;
    const hoursStyle = clock.rejected ? "whitespace-nowrap text-muted line-through" : "whitespace-nowrap";
    const method = clockSource(clock);
    const paid = clock.paidMinutes != null ? formatDuration(clock.paidMinutes) : "—";
    const paidDiffers =
      clock.paidMinutes != null && clock.workedMinutes != null && Math.round(clock.paidMinutes) !== Math.round(clock.workedMinutes);
    const breakNote = clock.breakMinutes > 0 && `−${clock.breakMinutes} dk mola`;

    // Tolerans aşıldıysa ve henüz onaylanmadıysa satırda onay düğmesi çıkar.
    const planned = fixable && clock.checkOutTime && clock.scheduledStart && clock.scheduledEnd;
    const lateMin = planned ? (Date.parse(clock.checkInTime) - Date.parse(clock.scheduledStart!)) / 60000 : 0;
    const earlyMin = planned ? (Date.parse(clock.scheduledEnd!) - Date.parse(clock.checkOutTime!)) / 60000 : 0;
    const needLate = planned && !clock.lateApproved && lateMin > settings.lateGraceMinutes;
    const needEarly = planned && !clock.earlyLeaveApproved && earlyMin > settings.earlyLeaveGraceMinutes;
    const approved = planned && (clock.lateApproved || clock.earlyLeaveApproved);
    // Bekleyen geç çıkışın kararı üstteki kartta verilir; satır yalnız verilmiş kararı çevirir.
    const extraMin = lateLeaveMinutes(clock);

    const badges = clock.rejected ? [<Badge key="no" tone="danger">Reddedildi</Badge>] : [
      (isPendingClock(clock) || clock.breaks.some((b) => b.waiting || b.endPending)) && <Badge key="wait" tone="warning">Onay bekliyor</Badge>,
      !clock.checkOutTime && (clockState(clock) === "break"
        ? <RestingBadge key="in" clock={clock} />
        : <Badge key="in" tone="success" dot>İçeride</Badge>),
      clock.corrected && (clock.method !== "Added" || clock.originalCheckInTime) && <Badge key="fix" tone="info">Düzeltildi</Badge>,
      clock.isLate && <Badge key="late" tone="danger">Geç kaldı</Badge>,
      clock.lateApproved && <Badge key="late-ok" tone="success">Geç giriş onaylı</Badge>,
      clock.earlyLeaveApproved && <Badge key="early-ok" tone="success">Erken çıkış onaylı</Badge>,
      extraMin !== null && (
        <Badge key="late-out" tone={clock.lateLeaveApproved ? "success" : "neutral"}>
          {clock.lateLeaveApproved ? "Geç çıkış onaylı" : "Geç çıktı"}, {formatDuration(extraMin)}
        </Badge>
      ),
    ].filter(Boolean);
    const approvals = [
      needLate && (
        <Button key="late" type="button" size="sm" variant="secondary" leftIcon={<ShieldCheck />} disabled={busy}
          onClick={() => handleApprove(clock, { lateApproved: true })}>
          Geç girişi onayla
        </Button>
      ),
      needEarly && (
        <Button key="early" type="button" size="sm" variant="secondary" leftIcon={<ShieldCheck />} disabled={busy}
          onClick={() => handleApprove(clock, { earlyLeaveApproved: true })}>
          Erken çıkışı onayla
        </Button>
      ),
      approved && (
        <Button key="undo" type="button" size="sm" variant="ghost" disabled={busy}
          onClick={() => handleApprove(clock, { lateApproved: false, earlyLeaveApproved: false })}>
          Onayı kaldır
        </Button>
      ),
      fixable && clock.lateLeaveApproved === false && (
        <Button key="late-out" type="button" size="sm" variant="secondary" leftIcon={<ShieldCheck />} disabled={busy}
          onClick={() => decide(clock, () => decideClockRequest(clock.id, true, null, true))}>
          Geç çıkışı onayla
        </Button>
      ),
      fixable && clock.lateLeaveApproved === true && (
        <Button key="late-out-no" type="button" size="sm" variant="ghost" disabled={busy} onClick={() => setCutting(clock)}>
          Geç çıkışı reddet
        </Button>
      ),
    ].filter(Boolean);
    const edit = fixable && (
      <IconButton type="button" label={`Saati düzelt: ${clock.userFullName}, ${day}`} onClick={() => setCorrecting({ clock, breaks: false })}>
        <Pencil />
      </IconButton>
    );
    const rests = startedBreaks(clock).map((b) => <span key={b.id} className="block text-xs tabular-nums text-muted">{breakLine(b, !clock.checkOutTime)}</span>);
    const added = clock.method === "Added" && !clock.originalCheckInTime;
    const original = clock.rejected ? (
      <p className="text-xs text-muted">Neden: {clock.rejectNote}</p>
    ) : added ? (
      <p className="text-xs text-muted"><span className="xl:hidden">{method}: </span><span className="max-xl:hidden">Neden: </span>{clock.correctionNote}</p>
    ) : clock.corrected && (
      <p className="text-xs text-muted">
        Orijinal {formatTime(clock.originalCheckInTime ?? clock.checkInTime)} –{" "}
        {clock.originalCheckOutTime ? formatTime(clock.originalCheckOutTime) : "…"}
        {clock.correctionNote ? `: ${clock.correctionNote}` : ""}
      </p>
    );
    const cut = clock.lateLeaveApproved === false && (
      <p className="text-xs text-muted">Geç çıkış ücrete eklenmedi: {clock.lateLeaveNote}</p>
    );
    const status = (badges.length > 0 || approvals.length > 0) && (
      <div className="flex flex-wrap items-center gap-1.5">
        {badges}
        {approvals}
      </div>
    );

    return (
      <TR key={clock.id}>
        <TD className="max-xl:align-top max-sm:pr-2!">
          <div className="flex items-center gap-2.5 max-xl:items-start">
            <Avatar name={clock.userFullName} size="sm" />
            <div className="min-w-0">
              <p className="font-medium text-ink">{clock.userFullName}</p>
              <div className="mt-0.5 space-y-1.5 xl:hidden">
                <p className="text-[13px] tabular-nums text-muted">
                  {day}, <span className={hoursStyle}>{hours}</span>
                </p>
                {method && !added && <p className="text-xs text-muted">{method}</p>}
                {rests.length > 0 && <div>{rests}</div>}
                {status}
                {original}
                {cut}
              </div>
            </div>
          </div>
        </TD>
        <TD className="whitespace-nowrap text-muted max-xl:hidden">{day}</TD>
        <TD className="tabular-nums max-xl:hidden">
          <span className={hoursStyle}>{hours}</span>
          {method && <span className="block text-xs text-muted">{method}</span>}
          {rests}
        </TD>
        <TD align="right" className="whitespace-nowrap text-ink-soft max-xl:align-top max-xl:pl-0!">
          {clock.workedMinutes != null ? formatDuration(clock.workedMinutes) : "—"}
          <span className="block whitespace-normal text-xs text-muted xl:hidden">
            {paidDiffers && <span className="block">ücrete esas <span className="whitespace-nowrap">{paid}</span></span>}
            {breakNote && <span className="block whitespace-nowrap">{breakNote}</span>}
          </span>
          {edit && <span className="-mb-2 -mr-2.5 mt-0.5 block sm:hidden">{edit}</span>}
        </TD>
        <TD align="right" className="whitespace-nowrap max-xl:hidden">
          <span className={paidDiffers ? "font-medium text-ink" : "text-muted"}>{paid}</span>
          {breakNote && <span className="block text-xs text-muted">{breakNote}</span>}
        </TD>
        <TD className="max-xl:hidden">
          <div className="space-y-1.5">
            {status || <Badge quiet>Tamamlandı</Badge>}
            {original}
            {cut}
          </div>
        </TD>
        <TD className="w-px py-1.5! pl-0! pr-3! max-xl:align-top max-sm:hidden">
          {edit}
        </TD>
      </TR>
    );
  }

  return (
    <>
      <PageHeader
        title="Puantaj"
        description={rule.requireQr ? "Ekibin giriş-çıkış kayıtları. Saatler yalnızca şubedeki QR okutularak yazılır." : "Ekibin giriş-çıkış kayıtları. Üstteki düğmeler kendi saatlerini yazar."}
        actions={
          <>
            <Button type="button" variant="secondary" className="max-sm:hidden!" leftIcon={<QrCode />} onClick={() => setQrOpen(true)}>
              QR kodunu göster
            </Button>
            {rule.requireQr ? (
              // Yöneticinin kendi girişi: telefonla okutulur, bilgisayarda işe yaramaz.
              <>
                <Button type="button" className="lg:hidden!" leftIcon={<ScanQrCode />} onClick={() => { own.clearError(); setScanning(true); }} loading={own.loading === "scan"} disabled={own.busy}>
                  {qrLabel(myState, rule.trackBreaks, true)}
                </Button>
                {myState === "asking" && <WithdrawButton loading={own.loading} busy={own.busy} onPress={(a) => { setError(null); own.press(a); }} />}
                <Button type="button" variant="ghost" className="max-lg:-ml-3.5 max-sm:hidden!" onClick={() => setNoCode(true)}>
                  Kodu okutamıyorum
                </Button>
              </>
            ) : (
              <div data-fill="" className="flex flex-wrap gap-2 max-sm:min-w-0 max-sm:flex-1 max-sm:*:flex-1">
                <ClockButtons actions={myActions} loading={own.loading} busy={own.busy} onPress={(a) => { setError(null); own.press(a); }} />
              </div>
            )}
            <div className="sm:hidden">
              <ActionMenu
                label="Puantaj işlemleri"
                items={[
                  { label: "QR kodunu göster", icon: <QrCode />, onSelect: () => setQrOpen(true) },
                  ...(addable && addable.length > 0 ? [{ label: "Kayıt ekle", icon: <Plus />, onSelect: () => setAdding(true) }] : []),
                  ...(rule.requireQr ? [{ label: "Kodu okutamıyorum", icon: <CircleHelp />, onSelect: () => setNoCode(true) }] : []),
                ]}
              />
            </div>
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
              ).map(([value, label]) => ({ value, label, count: clocks.filter((c) => !c.rejected && inPeriod(c, value)).length }))}
            />
          )}
          {addable && addable.length > 0 && (
            <Button type="button" variant="secondary" className="max-sm:hidden! sm:ml-auto" leftIcon={<Plus />} onClick={() => setAdding(true)}>
              Kayıt ekle
            </Button>
          )}
        </div>
      </PageHeader>

      <div className="space-y-4">
        {shownError && (
          <Alert ref={errorRef} tone="danger" title="İşlem yapılamadı" onDismiss={() => { setError(null); own.clearError(); }}>
            {shownError}
          </Alert>
        )}
        {own.notice && <Alert tone={own.notice.tone} onDismiss={own.clearNotice}>{own.notice.text}</Alert>}
        {note && <p className="text-[13px] text-muted">{note}</p>}

        {noScreen && (
          <Alert title="Bu şubede kodu gösteren ekran yok">
            Ekip kodu okutamazsa giriş ve çıkışları onayına düşer.{" "}
            <Link href="/sube-ekrani" className="font-medium text-ink underline underline-offset-2">Şube ekranını kur</Link>
          </Alert>
        )}

        <ClockRequests requests={requests} onCorrect={(clock, breaks) => setCorrecting({ clock, breaks })} />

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
            <p className="grid grid-cols-[auto_auto_auto] justify-between gap-x-6 border-b border-line px-5 py-3.5 text-[13px] text-muted max-sm:[&_strong]:block max-sm:[&_strong]:text-lg max-sm:[&_strong]:leading-6 sm:flex sm:justify-start">
              <span>
                Toplam süre <strong className="font-semibold tabular-nums text-ink">{formatDuration(totalMinutes)}</strong>
              </span>
              <span>
                İçeride <strong className="font-semibold tabular-nums text-ink">{insideCount}</strong>
                {restingCount > 0 && <span className="max-sm:block">, {restingCount} kişi molada</span>}
              </span>
              <span>
                Geç giriş <strong className="font-semibold tabular-nums text-ink">{lateCount}</strong>
              </span>
            </p>
            {/* Geniş ekranda sütunlar; dar ekranda tarih, saat ve durum adın altında durur, yana kayma olmaz. */}
            <Table>
              <THead>
                <TR className="hover:bg-transparent">
                  <TH>Personel</TH>
                  <TH className="max-xl:hidden">Tarih</TH>
                  <TH className="max-xl:hidden">Giriş ve çıkış</TH>
                  <TH align="right">Süre</TH>
                  <TH align="right" className="max-xl:hidden">Ücrete esas</TH>
                  <TH className="max-xl:hidden">Durum</TH>
                  <TH className="w-px pl-0! pr-3! max-sm:hidden"><span className="sr-only">Düzelt</span></TH>
                </TR>
              </THead>
              <TBody>{visible.map(row)}</TBody>
            </Table>
          </Card>
        )}
      </div>
      {correcting && (
        <CorrectTimeClockModal
          // Mola kaydedilince pencere yeni hâli göstersin.
          clock={clocks.find((c) => c.id === correcting.clock.id) ?? correcting.clock}
          trackBreaks={rule.trackBreaks}
          breakTypes={rule.breakTypes}
          startOnBreaks={correcting.breaks}
          onClose={() => setCorrecting(null)}
        />
      )}
      {cutting && <RejectModal clock={cutting} change onClose={() => setCutting(null)} onRejected={() => router.refresh()} />}
      {adding && addable && <AddTimeClockModal branchId={branchId} people={addable} today={today} onClose={() => setAdding(false)} />}
      {noCode && <NoCodeModal branchId={branchId} state={myState} rule={rule} onClose={() => setNoCode(false)} />}
      {scanning && <ClockScanner onScan={(code) => { setScanning(false); setError(null); void own.scan(code); }} onClose={() => setScanning(false)} />}
      {own.choice && <ChoiceModal clock={own} onRescan={() => setScanning(true)} />}
      {own.picking && <BreakTypeModal clock={own} needsApproval={rule.breakNeedsApproval} />}
      {qrOpen && <ClockQrModal branchId={branchId} branchName={branchName} canSetUp={addable !== null} onClose={() => { setQrOpen(false); if (openQr) router.replace("/timeclock"); }} />}
    </>
  );
}

// Süren molada kalan ya da aşılan süre; dakikası yeter.
function RestingBadge({ clock }: { clock: TimeClockDto }) {
  const now = useWallClock();
  const rest = currentBreak(clock);
  return <Badge tone="info" dot>{now && rest?.startTime ? restingText(rest, now) : "Molada"}</Badge>;
}
