"use client";

import { useState, useSyncExternalStore, type ReactNode } from "react";
import { Clock, ScanQrCode } from "lucide-react";
import { cn } from "@/lib/cn";
import { formatDayLong, formatDayShort, formatTime, todayIso } from "@/lib/date";
import { useRefreshEvery } from "@/lib/use-refresh-every";
import { useWallClock } from "@/lib/use-wall-clock";
import { formatDuration } from "@/lib/format";
import ChoiceModal from "@/components/timeclock/ChoiceModal";
import ClockButtons, { WithdrawButton } from "@/components/timeclock/ClockButtons";
import ClockScanner from "@/components/timeclock/ClockScanner";
import NoCodeModal from "@/components/timeclock/NoCodeModal";
import RollingClock from "@/components/timeclock/RollingClock";
import { BreakTypeModal } from "@/components/timeclock/BreakTypes";
import { BreakCountdown } from "./BreakCountdown";
import { savedCopyTime, subscribeOnline } from "@/lib/pwa";
import OfflineClockModal, { type OfflineDraft } from "./OfflineClockModal";
import { useClockActions } from "@/components/timeclock/useClockActions";
import { Alert, Badge, Button, Card, EmptyState } from "@/components/ui";
import { isLateLeavePending, isPendingClock, lateLeaveText } from "@/lib/clock-source";
import { approvalNote, atTime, breakLine, buttonsFor, clockState, currentBreak, lastRejected, qrLabel, rejectedIds, rejectedText, startedBreaks, type ClockAction, type ClockState } from "@/lib/clock-state";
import type { ClockRuleDto, TimeClockDto } from "@/lib/types";

const minutesBetween = (from: string, to: string) => Math.round((Date.parse(`${to.slice(0, 16)}Z`) - Date.parse(`${from.slice(0, 16)}Z`)) / 60_000);

// Bu oturumda vazgeçilen istekten önceki retler (boşlukla ayrılmış id). Sayfa değişip dönülse de gösterilmez.
const DISMISSED = "shift_mola_ret";
const readDismissed = () => sessionStorage.getItem(DISMISSED) ?? "";
// Sayfa saklanan kopyadan açıldıysa telefon bağlı görünse de sunucuya ulaşılamamıştır.
const isOffline = () => !navigator.onLine || savedCopyTime() !== null;
const noChanges = () => () => {};

const STATUS: Record<ClockState, string> = {
  out: "Dışarıdasın",
  in: "İçeridesin",
  asking: "Molaya çıkma isteğin gönderildi",
  break: "Moladasın",
};

// Kartın koyu yüzü: dükkândaki şube ekranıyla aynı saat, altında kişinin durumu.
function NowPanel({ open, last, serverNow }: { open: TimeClockDto | null; last: TimeClockDto | undefined; serverNow: string }) {
  const now = useWallClock();
  const state = clockState(open);
  const rest = currentBreak(open);
  const resting = state === "break" && !!rest?.startTime;
  const left = open?.scheduledEnd && now ? minutesBetween(now, open.scheduledEnd) : null;
  const inside = open && now ? Math.max(0, minutesBetween(open.checkInTime, now)) : 0;
  // Az önce geç çıkan kişi, fazla süresinin beklediğini geçmişe inmeden görür.
  const waiting = last?.checkOutTime && isLateLeavePending(last) && last.checkOutTime.slice(0, 10) === now?.slice(0, 10) ? lateLeaveText(last) : null;
  const entry = open && `${open.checkInTime.slice(0, 10) === now?.slice(0, 10) ? "" : `${formatDayShort(open.checkInTime)} `}${formatTime(open.checkInTime)}`;

  return (
    <div className="bg-espresso px-5 pb-5 pt-4 text-foam">
      <div className="flex items-start justify-between gap-4 text-[13px]">
        {/* Durum değişince (giriş, mola, çıkış) yazı yeniden yerine oturur: işlem gerçekleşti hissi. */}
        <p role="status" className="min-w-0">
          <span key={state} className="flex animate-rise-in items-center gap-2 font-medium">
            <span aria-hidden="true" className={cn("size-2 shrink-0 rounded-full", state === "in" ? "bg-accent" : state === "out" ? "border-[1.5px] border-mocha" : "border-[1.5px] border-accent")} />
            {resting ? `${STATUS[state]}, ${rest!.typeName}` : STATUS[state]}
          </span>
        </p>
        <p className="shrink-0 text-latte">{now ? formatDayLong(now) : ""}</p>
      </div>

      {resting ? (
        <div className="mt-3 space-y-3">
          <BreakCountdown rest={rest!} serverNow={serverNow} />
          {(open!.checkInPending || open!.isLate) && (
            <p className="border-t border-espresso-line pt-3 text-center text-[13px] text-accent-soft">
              {[open!.checkInPending && "Girişin onay bekliyor.", open!.isLate && "Geç giriş olarak kaydedildi."].filter(Boolean).join(" ")}
            </p>
          )}
        </div>
      ) : (
        <RollingClock time={now?.slice(11) ?? "00:00"} className={cn("mx-auto my-1 text-[clamp(4rem,22vw,5.5rem)]", !now && "invisible")} />
      )}

      {resting ? null : open ? (
        <div className={cn("space-y-3", !now && "invisible")}>
          <p className="text-center text-sm tabular-nums">
            {state === "asking" && rest?.requestedAt ? (
              <>{atTime(rest.requestedAt)} sordun. Onaylanınca molan başlar.</>
            ) : left === null ? (
              <>Giriş {entry}{inside > 0 && <>, {formatDuration(inside)} oldu</>}</>
            ) : left > 0 ? (
              <>Vardiyanın bitmesine {formatDuration(left)} var</>
            ) : (
              <>Vardiyan bitti, çıkış yapmayı unutma</>
            )}
          </p>
          {open.scheduledEnd && left !== null && (
            <div>
              <div aria-hidden="true" className="h-2 overflow-hidden rounded-[3px] bg-espresso-line">
                <span
                  className="block h-full origin-left bg-accent transition-transform duration-500 ease-out motion-reduce:transition-none"
                  style={{ transform: `scaleX(${left <= 0 ? 1 : Math.max(0.02, inside / (inside + left))})` }}
                />
              </div>
              <p className="mt-2 flex justify-between gap-4 text-[13px] tabular-nums text-latte">
                <span>Giriş {entry}</span>
                <span>Bitiş {formatTime(open.scheduledEnd)}</span>
              </p>
            </div>
          )}
          {(open.checkInPending || open.isLate) && (
            <p className="border-t border-espresso-line pt-3 text-center text-[13px] text-accent-soft">
              {[open.checkInPending && "Girişin onay bekliyor.", open.isLate && "Geç giriş olarak kaydedildi."].filter(Boolean).join(" ")}
            </p>
          )}
        </div>
      ) : (
        <p className={cn("text-balance text-center text-sm", waiting ? "text-accent-soft" : "text-latte")}>
          {waiting ? `${waiting}.` : "Vardiyana başlarken giriş yap."}
        </p>
      )}
    </div>
  );
}

// Personel Giriş/Çıkış/Mola. branchId /me'den (birincil şube; clock-in ZORUNLU alanı). Kimlik
// token'dan → kayıt sahtelenemez. Açık kayıt (checkOutTime=null) varsa "içeride".
export default function StaffClock({
  userId,
  branchId,
  initialRecords,
  rule,
  children,
}: {
  userId: string;
  branchId: string | null;
  initialRecords: TimeClockDto[];
  rule: ClockRuleDto;
  children?: ReactNode; // vardiya sonu sorusu
}) {
  const [scanning, setScanning] = useState(false);
  const [noCode, setNoCode] = useState(false);
  const [draft, setDraft] = useState<OfflineDraft | null>(null);
  const noConnection = useSyncExternalStore(subscribeOnline, isOffline, () => false);
  const clock = useClockActions(branchId, rule.breakTypes);

  const offline = noConnection || clock.lost;

  const open = initialRecords.find((r) => r.checkOutTime == null) ?? null;
  const history = initialRecords.filter((r) => r.checkOutTime != null).slice(0, 10);
  const state = clockState(open);
  const actions = rule.requireQr ? [] : buttonsFor(state, rule.trackBreaks);
  // Basınca durum zaten yeniden çizilir; ayrıca abonelik gerekmez.
  const dismissed = useSyncExternalStore(noChanges, readDismissed, () => "");
  const rejected = rule.trackBreaks ? lastRejected(initialRecords, todayIso(), dismissed.split(" ")) : null;

  function press(action: ClockAction) {
    if (action === "cancel") sessionStorage.setItem(DISMISSED, rejectedIds(initialRecords).join(" "));
    clock.press(action);
  }
  const note = actions.length > 0 ? approvalNote(actions, rule.needsApproval, rule.breakNeedsApproval) : null;
  // Yanıt beklerken onay ekrana kendiliğinden düşsün.
  useRefreshEvery(10_000, state === "asking");

  const openScanner = () => { clock.clearError(); clock.clearNotice(); setScanning(true); };

  return (
    <div className="space-y-6 panel:lg:grid panel:lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)] panel:lg:items-start panel:lg:gap-6 panel:lg:space-y-0">
      {clock.error && !clock.lost && !clock.choice && !clock.picking && <Alert className="panel:lg:col-span-full" tone="danger">{clock.error}</Alert>}
      {clock.notice && <Alert className="panel:lg:col-span-full" tone={clock.notice.tone} onDismiss={clock.clearNotice}>{clock.notice.text}</Alert>}

      <div className="space-y-6">
        <Card className="overflow-hidden">
          <NowPanel open={open} last={history[0]} serverNow={rule.serverNow} />
          <div className="p-4">
            {offline ? (
              <div className="space-y-2">
                <p className="text-balance pb-1 text-center text-[13px] text-muted">
                  İnternet yok. Girişin ya da çıkışın telefonda bekler, sonra yöneticinin onayına gider. Mola için internet gerekir.
                </p>
                <Button type="button" size="lg" fullWidth onClick={openScanner} leftIcon={<ScanQrCode />}>Kodu okut</Button>
                {(open || branchId) && (
                  <Button type="button" variant="ghost" size="lg" fullWidth onClick={() => setDraft({ at: Date.now(), code: null })}>Kodu okutamıyorum</Button>
                )}
                {clock.lost && !noConnection && <Button type="button" variant="ghost" size="lg" fullWidth loading={clock.busy} onClick={clock.retry}>Yeniden bağlan</Button>}
              </div>
            ) : (
            <div className="space-y-2">
              {rejected && (
                <p role="status" className="pb-1 text-center text-[13px] text-warning-ink wrap-anywhere">
                  {rejectedText(rejected)}
                </p>
              )}
              <ClockButtons actions={actions} loading={clock.loading} busy={clock.busy} size="lg" fullWidth onPress={press} />
              {note && <p className="text-balance text-center text-[13px] text-muted">{note}</p>}
              <Button
                type="button"
                variant={!rule.requireQr ? "ghost" : state === "out" || state === "break" ? "success" : "primary"}
                size="lg"
                fullWidth
                loading={clock.loading === "scan"}
                disabled={clock.busy}
                onClick={openScanner}
                leftIcon={<ScanQrCode />}
              >
                {qrLabel(state, rule.trackBreaks, rule.requireQr)}
              </Button>
              {rule.requireQr && state === "asking" && <WithdrawButton loading={clock.loading} busy={clock.busy} size="lg" fullWidth onPress={press} />}
              {rule.requireQr && (open || branchId) && (
                <Button type="button" variant="ghost" size="lg" fullWidth disabled={clock.busy} onClick={() => { clock.clearError(); setNoCode(true); }}>
                  Kodu okutamıyorum
                </Button>
              )}
            </div>
            )}
          </div>
        </Card>
        {scanning && (
          <ClockScanner
            onClose={() => setScanning(false)}
            onScan={async (code) => {
              const at = Date.now();
              setScanning(false);
              if (offline || !(await clock.scan(code))) setDraft({ at, code });
            }}
          />
        )}
        {clock.choice && <ChoiceModal clock={clock} onRescan={openScanner} />}
        {clock.picking && <BreakTypeModal clock={clock} needsApproval={rule.breakNeedsApproval} />}

        {draft && <OfflineClockModal draft={draft} userId={userId} branchId={open?.branchId ?? branchId ?? ""} onClose={() => setDraft(null)} />}
        {noCode && <NoCodeModal branchId={open?.branchId ?? branchId!} state={state} rule={rule} onClose={() => setNoCode(false)}
          onUnreachable={(at) => { setNoCode(false); setDraft({ at, code: null }); }} />}

        {children}
      </div>

      <section className="space-y-2">
        <h2 className="text-heading text-ink">Son kayıtlar</h2>
        {history.length === 0 ? (
          <EmptyState
            bordered
            compact
            icon={<Clock />}
            title="Henüz kayıt yok"
            description="Tamamlanan giriş/çıkışların burada görünür."
          />
        ) : (
          <Card>
            <ul className="divide-y divide-line">
              {history.map((r) => (
                <li key={r.id} className="flex items-center justify-between gap-3 px-5 py-3.5">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-ink">{formatDayShort(r.checkInTime)}</p>
                    <p className="text-[13px] tabular-nums text-muted">
                      {formatTime(r.checkInTime)} – {r.checkOutTime ? formatTime(r.checkOutTime) : ""}
                    </p>
                    {startedBreaks(r).map((b) => <p key={b.id} className="text-[13px] tabular-nums text-muted">{breakLine(b, !r.checkOutTime)}</p>)}
                    {lateLeaveText(r) && <p className="text-[13px] text-muted wrap-anywhere">{lateLeaveText(r)}</p>}
                  </div>
                  <div className="flex flex-wrap items-center justify-end gap-2">
                    {(isPendingClock(r) || r.breaks.some((b) => b.endPending)) && <Badge tone="warning">Onay bekliyor</Badge>}
                    {r.isLate && <Badge tone="warning">Geç giriş</Badge>}
                    {r.workedMinutes != null && (
                      <span className="text-sm font-medium tabular-nums text-ink-soft">
                        {formatDuration(r.workedMinutes)}
                      </span>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </section>
    </div>
  );
}
