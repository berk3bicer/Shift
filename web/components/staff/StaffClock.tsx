"use client";

import { useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Clock, LogIn, LogOut, ScanQrCode } from "lucide-react";
import { clockIn, clockOut, scanClock } from "@/lib/api-client";
import { cn } from "@/lib/cn";
import { formatDayLong, formatDayShort, formatTime } from "@/lib/date";
import { useWallClock } from "@/lib/use-wall-clock";
import { formatDuration } from "@/lib/format";
import ClockScanner from "@/components/timeclock/ClockScanner";
import NoCodeModal from "@/components/timeclock/NoCodeModal";
import RollingClock from "@/components/timeclock/RollingClock";
import { Alert, Badge, Button, Card, EmptyState } from "@/components/ui";
import { isLateLeavePending, isPendingClock, lateLeaveText } from "@/lib/clock-source";
import type { TimeClockDto } from "@/lib/types";

const minutesBetween = (from: string, to: string) => Math.round((Date.parse(`${to.slice(0, 16)}Z`) - Date.parse(`${from.slice(0, 16)}Z`)) / 60_000);

// Kartın koyu yüzü: dükkândaki şube ekranıyla aynı saat, altında kişinin durumu.
function NowPanel({ open, last }: { open: TimeClockDto | null; last: TimeClockDto | undefined }) {
  const now = useWallClock();
  const left = open?.scheduledEnd && now ? minutesBetween(now, open.scheduledEnd) : null;
  const inside = open && now ? Math.max(0, minutesBetween(open.checkInTime, now)) : 0;
  // Az önce geç çıkan kişi, fazla süresinin beklediğini geçmişe inmeden görür.
  const waiting = last?.checkOutTime && isLateLeavePending(last) && last.checkOutTime.slice(0, 10) === now?.slice(0, 10) ? lateLeaveText(last) : null;
  const entry = open && `${open.checkInTime.slice(0, 10) === now?.slice(0, 10) ? "" : `${formatDayShort(open.checkInTime)} `}${formatTime(open.checkInTime)}`;

  return (
    <div className="bg-espresso px-5 pb-5 pt-4 text-foam">
      <div className="flex items-center justify-between gap-4 text-[13px]">
        {/* Durum değişince (giriş/çıkış) yazı yeniden yerine oturur: işlem gerçekleşti hissi. */}
        <p role="status">
          <span key={open ? "in" : "out"} className="flex animate-rise-in items-center gap-2 font-medium">
            <span aria-hidden="true" className={cn("size-2 rounded-full", open ? "bg-accent" : "border-[1.5px] border-mocha")} />
            {open ? "İçeridesin" : "Dışarıdasın"}
          </span>
        </p>
        <p className="text-latte">{now ? formatDayLong(now) : ""}</p>
      </div>

      <RollingClock time={now?.slice(11) ?? "00:00"} className={cn("mx-auto my-1 text-[clamp(4rem,22vw,5.5rem)]", !now && "invisible")} />

      {open ? (
        <div className={cn("space-y-3", !now && "invisible")}>
          <p className="text-center text-sm tabular-nums">
            {left === null ? (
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

// Personel Giriş/Çıkış. branchId /me'den (birincil şube; clock-in ZORUNLU alanı). Kimlik
// token'dan → kayıt sahtelenemez. Açık kayıt (checkOutTime=null) varsa "içeride".
export default function StaffClock({
  branchId,
  initialRecords,
  requireQr,
  children,
}: {
  branchId: string | null;
  initialRecords: TimeClockDto[];
  requireQr: boolean; // ayar: giriş-çıkış yalnız şubedeki QR ile
  children?: ReactNode; // vardiya sonu sorusu
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [noCode, setNoCode] = useState(false);

  const open = initialRecords.find((r) => r.checkOutTime == null) ?? null;
  const history = initialRecords.filter((r) => r.checkOutTime != null).slice(0, 10);

  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await action();
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "İşlem yapılamadı.");
    } finally {
      setBusy(false);
    }
  }

  function clockByHand() {
    if (open) return run(clockOut);
    if (branchId) return run(() => clockIn(branchId));
    setError("Şube bilgin bulunamadı. Yöneticinle görüş.");
  }

  return (
    <div className="space-y-6">
      {error && <Alert tone="danger">{error}</Alert>}

      <Card className="overflow-hidden">
        <NowPanel open={open} last={history[0]} />
        <div className="p-4">
          <div className="space-y-2">
            {!requireQr && (
              <Button
                type="button"
                variant={open ? "primary" : "success"}
                size="lg"
                fullWidth
                loading={busy}
                onClick={clockByHand}
                leftIcon={open ? <LogOut /> : <LogIn />}
              >
                {open ? "Çıkış yap" : "Giriş yap"}
              </Button>
            )}
            <Button
              type="button"
              variant={!requireQr ? "ghost" : open ? "primary" : "success"}
              size="lg"
              fullWidth
              loading={requireQr && busy}
              disabled={busy}
              onClick={() => { setError(null); setScanning(true); }}
              leftIcon={<ScanQrCode />}
            >
              {!requireQr ? "QR okut" : open ? "QR okutup çıkış yap" : "QR okutup giriş yap"}
            </Button>
            {requireQr && (open || branchId) && (
              <Button type="button" variant="ghost" size="lg" fullWidth disabled={busy} onClick={() => { setError(null); setNoCode(true); }}>
                Kodu okutamıyorum
              </Button>
            )}
          </div>
        </div>
      </Card>
      {scanning && (
        <ClockScanner
          onClose={() => setScanning(false)}
          onScan={(code) => { setScanning(false); void run(() => scanClock(code.branchId, code.token)); }}
        />
      )}

      {noCode && <NoCodeModal branchId={open?.branchId ?? branchId!} leaving={!!open} onClose={() => setNoCode(false)} />}

      {children}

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
                    {lateLeaveText(r) && <p className="text-[13px] text-muted wrap-anywhere">{lateLeaveText(r)}</p>}
                  </div>
                  <div className="flex flex-wrap items-center justify-end gap-2">
                    {isPendingClock(r) && <Badge tone="warning">Onay bekliyor</Badge>}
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
