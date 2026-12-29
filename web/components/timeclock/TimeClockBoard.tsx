"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import type { ClockRuleDto, OvertimeSettingsDto, ShiftDto, TimeClockDto, TimeOffRequestDto } from "@/lib/types";
import { approveTimeClock, decideClockRequest, ApiClientError } from "@/lib/api-client";
import { CalendarDays, ChevronLeft, ChevronRight, CircleHelp, Clock, Pencil, Plus, QrCode, ScanQrCode, ShieldCheck, X } from "lucide-react";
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
import { useRouter, useSearchParams } from "next/navigation";
import PeriodPicker from "./PeriodPicker";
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
  PeriodNav,
  SegmentedControl,
  Select,
  Table,
  TBody,
  TD,
  TH,
  THead,
  TR,
} from "@/components/ui";
import { formatDayRange, formatDayShort, formatTime, formatWeekdayShort } from "@/lib/date";
import { formatDuration } from "@/lib/format";
import { useReveal } from "@/lib/use-reveal";
import { approvalNote, breakLine, buttonsFor, clockState, currentBreak, pendingItems, qrLabel, restingText, startedBreaks } from "@/lib/clock-state";
import { useRefreshEvery } from "@/lib/use-refresh-every";
import { useWallClock } from "@/lib/use-wall-clock";
import { clockSource, isPendingClock, lateLeaveMinutes } from "@/lib/clock-source";
import { TIME_OFF_TYPE } from "@/lib/status";
import { buildEntries, dayPeriod, matches, monthPeriod, movePeriod, periodLabel, personSummary, showGroups, weekPeriod, type Entry, type Period } from "@/lib/timeclock-view";

/** "28 Ara Pzt" */
const dayWithName = (iso: string) => `${formatDayShort(iso)} ${formatWeekdayShort(iso)}`;

type Quick = "today" | "week" | "month" | "other";

// Puantaj (yönetici görünümü). Listede şubenin seçilen tarihlerdeki kayıtları, izinleri ve
// vardiyası olup giriş yapmayanlar; tarih, kişi ve kayıt türü adreste durur. Giriş/Çıkış butonu
// GİRİŞ YAPAN KULLANICIYI (token, meId) damgalar — backend clock-in token-user'dır.
// Personel şubedeki dönen QR'ı (10 sn'de bir değişir) telefonuyla okutarak giriş-çıkış yapar;
// "QR kodunu göster" bu ekranı açar. Ayarlarda "yalnız QR" açıksa panel düğmeleri kapanır; kodu
// okutamayanın girişi "Onay bekleyenler" kartına düşer, hiç giremeyeni yönetici "Kayıt ekle" ile yazar.
// Ücret: tolerans içindeki gecikme kesilmez; toleransı aşan ama haberin olan gecikmeyi
// satırdan onaylayıp kesintiyi kaldırırsın (gerçek saatler değişmez).
export default function TimeClockBoard({
  clocks,
  live,
  leaves,
  shifts,
  watchedIds,
  team,
  branchId,
  branchName,
  meId,
  decidableIds,
  addable,
  settings,
  rule,
  period,
  today,
  now,
  openQr = false,
  noScreen = false,
}: {
  period: Period;
  today: string;
  now: string; // duvar saati
  leaves: TimeOffRequestDto[] | null; // null: izinleri görme yetkim yok
  shifts: ShiftDto[];
  watchedIds: string[];
  team: { id: string; fullName: string }[];
  openQr?: boolean; // Başlangıç kartından gelince QR açık başlar
  noScreen?: boolean; // yalnız QR geçerli ama şubede kodu gösteren cihaz yok
  clocks: TimeClockDto[];
  live: TimeClockDto[]; // bugün, açık ve karar bekleyen kayıtlar (hangi tarihe bakılırsa bakılsın)
  branchId: string;
  branchName: string;
  meId: string;
  decidableIds: string[]; // kaydını onaylayıp düzeltebildiğim kişiler
  addable: { id: string; fullName: string }[] | null; // elle kayıt ekleyebildiğim kişiler; null: puantaj düzeltme yetkim yok
  settings: OvertimeSettingsDto;
  rule: ClockRuleDto;
}) {
  const router = useRouter();
  const params = useSearchParams();
  const [picking, setPicking] = useState(false);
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

  // ── Süzgeç ──
  const isCurrent = period.from <= today && today <= period.to;
  const groups = showGroups({ isCurrent, seesLeave: leaves !== null });
  const show = groups.flatMap((g) => g.options).find((o) => o.value === params.get("durum"))?.value ?? null;
  const entries = useMemo(
    () => buildEntries({ clocks, leaves: leaves ?? [], shifts, watched: new Set(watchedIds), period, now }),
    [clocks, leaves, shifts, watchedIds, period, now],
  );
  // Şubeden ayrılmış ama bu tarihlerde kaydı olan da seçilebilsin.
  const people = useMemo(() => {
    const names = new Map(team.map((p) => [p.id, p.fullName]));
    for (const c of clocks) if (!names.has(c.userId)) names.set(c.userId, c.userFullName ?? "");
    return [...names].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name, "tr"));
  }, [team, clocks]);
  const person = people.find((p) => p.id === params.get("kisi")) ?? null;
  const ofPerson = person ? entries.filter((e) => e.userId === person.id) : entries;
  const visible = ofPerson.filter((e) => matches(e, show, now, settings));
  const filtered = person !== null || show !== null;

  const hrefWith = (patch: Record<string, string | null>) => {
    const q = new URLSearchParams(params);
    q.delete("qr");
    for (const [k, v] of Object.entries(patch)) if (v) q.set(k, v); else q.delete(k);
    return `/timeclock${q.size ? `?${q}` : ""}`;
  };
  const periodHref = (p: Period) => hrefWith({ month: null, from: p.from, to: p.to });
  // Kişi ve kayıt türü eldeki satırları süzer, sunucuya gidilmez.
  const setFilter = (patch: { kisi?: string | null; durum?: string | null }) => window.history.replaceState(null, "", hrefWith(patch));
  const openPeriod = (p: Period) => { setPicking(false); router.push(periodHref(p), { scroll: false }); };

  const quickPeriods: Record<Exclude<Quick, "other">, Period> = { today: dayPeriod(today), week: weekPeriod(today), month: monthPeriod(today.slice(0, 7)) };
  const quick = (Object.keys(quickPeriods) as Exclude<Quick, "other">[]).find((k) => quickPeriods[k].from === period.from && quickPeriods[k].to === period.to) ?? "other";
  const next = movePeriod(period, 1);

  // Reddedilen giriş listede durur, hiçbir sayıya girmez.
  const counted = visible.flatMap((e) => (e.kind === "clock" && !e.clock.rejected ? [e.clock] : []));
  const totalMinutes = counted.reduce((sum, c) => sum + (c.workedMinutes ?? 0), 0);
  const insideCount = counted.filter((c) => c.checkOutTime === null).length;
  const restingCount = counted.filter((c) => c.checkOutTime === null && clockState(c) === "break").length;
  const lateCount = counted.filter((c) => c.isLate).length;
  const summary = person ? personSummary(ofPerson, today) : null;
  const figures: [string, string][] = summary ? [
    ["Çalıştığı gün", String(summary.days)],
    ["Toplam süre", formatDuration(summary.worked)],
    ["Geç giriş", String(summary.late)],
    ["Mola", formatDuration(summary.rest)],
    ...(leaves ? [["İzinli gün", String(summary.leave)], ["Giriş yapmadı", String(summary.missing)]] as [string, string][] : []),
  ] : [];
  // Karar bekleyenler tarihten ve kayıt türünden bağımsız durur; kişi seçiliyse yalnız onunkiler.
  const requests = pendingItems(live).filter((i) => decidableIds.includes(i.clock.userId) && (!person || i.clock.userId === person.id));

  // Giriş yapan kullanıcının açık kaydı (token user = meId). Düğmeleri personel ekranıyla aynı kuraldan.
  const myState = clockState(live.find((c) => c.userId === meId && c.checkOutTime === null && !c.rejected));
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
    const day = dayWithName(clock.checkInTime);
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
      <p className="text-xs text-muted">Geç çıkış süreye eklenmedi: {clock.lateLeaveNote}</p>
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
            {paidDiffers && <span className="block">sayılan süre <span className="whitespace-nowrap">{paid}</span></span>}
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
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <SegmentedControl<Quick>
              label="Hangi tarih"
              value={quick}
              onChange={(q) => (q === "other" ? setPicking(true) : openPeriod(quickPeriods[q]))}
              options={[
                { value: "today", label: "Bugün" },
                { value: "week", label: "Bu hafta" },
                { value: "month", label: "Bu ay" },
                { value: "other", label: "Tarih seç" },
              ]}
            />
            <PeriodNav label="Tarih" className="max-sm:w-full max-sm:justify-between">
              <ButtonLink href={periodHref(movePeriod(period, -1))} scroll={false} variant="ghost" iconOnly aria-label="Önceki" title="Önceki">
                <ChevronLeft />
              </ButtonLink>
              <Button type="button" variant="ghost" className="min-w-36 px-2!" leftIcon={<CalendarDays />} onClick={() => setPicking(true)} title="Takvimi aç">
                <span className="tabular-nums text-ink">{periodLabel(period, today)}</span>
              </Button>
              {next.from > today ? (
                <span className="size-10 desk:size-9" />
              ) : (
                <ButtonLink href={periodHref(next)} scroll={false} variant="ghost" iconOnly aria-label="Sonraki" title="Sonraki">
                  <ChevronRight />
                </ButtonLink>
              )}
            </PeriodNav>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Select aria-label="Kişi" wrapperClassName="max-sm:w-full sm:w-52" value={person?.id ?? ""} onChange={(e) => setFilter({ kisi: e.target.value || null })}>
              <option value="">Bütün ekip</option>
              {people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </Select>
            <Select aria-label="Hangi kayıtlar" wrapperClassName="max-sm:w-full sm:w-72" value={show ?? ""} onChange={(e) => setFilter({ durum: e.target.value || null })}>
              <option value="">Bütün kayıtlar</option>
              {groups.map((g) => (
                <optgroup key={g.label} label={g.label}>
                  {g.options.map((o) => <option key={o.value} value={o.value}>{o.label} ({ofPerson.filter((e) => matches(e, o.value, now, settings)).length})</option>)}
                </optgroup>
              ))}
            </Select>
            {filtered && (
              <Button type="button" variant="ghost" leftIcon={<X />} onClick={() => setFilter({ kisi: null, durum: null })}>
                Filtreyi temizle
              </Button>
            )}
            {addable && addable.length > 0 && (
              <Button type="button" variant="secondary" className="max-sm:hidden! sm:ml-auto" leftIcon={<Plus />} onClick={() => setAdding(true)}>
                Kayıt ekle
              </Button>
            )}
          </div>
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

        {visible.length === 0 ? (
          <EmptyState
            bordered
            icon={<Clock />}
            title={filtered ? "Bu seçime uyan kayıt yok" : `${periodLabel(period, today)} için kayıt yok`}
            description={filtered ? "Başka bir tarih, kişi ya da kayıt türü seçebilirsin." : "Ekip giriş ve çıkış yaptıkça kayıtlar burada toplanır."}
            action={filtered ? (
              <Button type="button" variant="secondary" onClick={() => setFilter({ kisi: null, durum: null })}>Filtreyi temizle</Button>
            ) : (
              <Button type="button" variant="secondary" onClick={() => setPicking(true)}>Başka tarih seç</Button>
            )}
          />
        ) : (
          <Card className="overflow-hidden">
            {summary ? (
              <dl className="grid grid-cols-3 gap-x-6 gap-y-3 border-b border-line px-5 py-4 sm:flex sm:flex-wrap sm:gap-x-9">
                {figures.map(([label, value]) => (
                  <div key={label}>
                    <dt className="text-[13px] text-muted">{label}</dt>
                    <dd className="text-lg font-semibold leading-7 tabular-nums text-ink">{value}</dd>
                  </div>
                ))}
              </dl>
            ) : counted.length > 0 && (
              <p className="grid grid-cols-[auto_auto_auto] justify-between gap-x-6 border-b border-line px-5 py-3.5 text-[13px] text-muted max-sm:[&_strong]:block max-sm:[&_strong]:text-lg max-sm:[&_strong]:leading-6 sm:flex sm:justify-start">
                <span>
                  Toplam süre <strong className="font-semibold tabular-nums text-ink">{formatDuration(totalMinutes)}</strong>
                </span>
                {isCurrent && (
                  <span>
                    İçeride <strong className="font-semibold tabular-nums text-ink">{insideCount}</strong>
                    {restingCount > 0 && <span className="max-sm:block">, {restingCount} kişi molada</span>}
                  </span>
                )}
                <span>
                  Geç giriş <strong className="font-semibold tabular-nums text-ink">{lateCount}</strong>
                </span>
              </p>
            )}
            {/* Geniş ekranda sütunlar; dar ekranda tarih, saat ve durum adın altında durur, yana kayma olmaz. */}
            <Table>
              <THead>
                <TR className="hover:bg-transparent">
                  <TH>Personel</TH>
                  <TH className="max-xl:hidden">Tarih</TH>
                  <TH className="max-xl:hidden">Giriş ve çıkış</TH>
                  <TH align="right">Süre</TH>
                  <TH align="right" className="max-xl:hidden">Sayılan süre</TH>
                  <TH className="max-xl:hidden">Durum</TH>
                  <TH className="w-px pl-0! pr-3! max-sm:hidden"><span className="sr-only">Düzelt</span></TH>
                </TR>
              </THead>
              <TBody>{visible.map((e) => (e.kind === "clock" ? row(e.clock) : <AwayRow key={e.key} entry={e} />))}</TBody>
            </Table>
          </Card>
        )}
      </div>
      {picking && <PeriodPicker period={period} today={today} onPick={openPeriod} onClose={() => setPicking(false)} />}
      {correcting && (
        <CorrectTimeClockModal
          // Mola kaydedilince pencere yeni hâli göstersin.
          clock={[...clocks, ...live].find((c) => c.id === correcting.clock.id) ?? correcting.clock}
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

// Kaydı olmayan satır: izin ya da yayınlanmış vardiyasına giriş yapılmamış gün.
function AwayRow({ entry }: { entry: Exclude<Entry, { kind: "clock" }> }) {
  const leave = entry.kind === "leave";
  const when = leave ? (entry.from === entry.to ? dayWithName(entry.from) : formatDayRange(entry.from, entry.to)) : dayWithName(entry.at);
  const plan = leave ? null : `Vardiyası ${formatTime(entry.shift.startTime)} – ${formatTime(entry.shift.endTime)}`;
  const badge = leave ? <Badge tone="info">{TIME_OFF_TYPE[entry.type]}</Badge> : <Badge tone="warning">Giriş kaydı yok</Badge>;
  return (
    <TR>
      <TD className="max-xl:align-top max-sm:pr-2!">
        <div className="flex items-center gap-2.5 max-xl:items-start">
          <Avatar name={entry.name} size="sm" />
          <div className="min-w-0">
            <p className="font-medium text-ink">{entry.name}</p>
            <div className="mt-0.5 space-y-1.5 xl:hidden">
              <p className="text-[13px] tabular-nums text-muted">{when}{plan && `, ${plan.toLocaleLowerCase("tr")}`}</p>
              {badge}
            </div>
          </div>
        </div>
      </TD>
      <TD className="whitespace-nowrap text-muted max-xl:hidden">{when}</TD>
      <TD className="tabular-nums text-muted max-xl:hidden">{plan ?? "İzinli"}</TD>
      <TD align="right" className="whitespace-nowrap text-ink-soft max-xl:align-top max-xl:pl-0!">{leave ? `${entry.days} gün` : "—"}</TD>
      <TD align="right" className="text-muted max-xl:hidden">—</TD>
      <TD className="max-xl:hidden">{badge}</TD>
      <TD className="max-sm:hidden" />
    </TR>
  );
}

// Süren molada kalan ya da aşılan süre; dakikası yeter.
function RestingBadge({ clock }: { clock: TimeClockDto }) {
  const now = useWallClock();
  const rest = currentBreak(clock);
  return <Badge tone="info" dot>{now && rest?.startTime ? restingText(rest, now) : "Molada"}</Badge>;
}
