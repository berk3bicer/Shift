"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { TriangleAlert } from "lucide-react";
import { fetchMyPulse, scanClock } from "@/lib/api-client";
import { waitingText } from "@/lib/clock-source";
import { formatTime } from "@/lib/date";
import { isExpiredScan, scanNotice } from "@/lib/clock-state";
import { formatDuration } from "@/lib/format";
import type { BreakTypeDto, MyPulseDto, ScanResultDto } from "@/lib/types";
import { Alert, ButtonLink, Card, Spinner } from "@/components/ui";
import PulseCard from "@/components/pulse/PulseCard";
import RollingClock from "@/components/timeclock/RollingClock";
import { ChoiceButtons } from "@/components/timeclock/ClockButtons";
import type { ClockChoice } from "@/components/timeclock/useClockActions";

type State =
  | { kind: "working" }
  | { kind: "done"; result: ScanResultDto }
  | { kind: "choose"; ticket: string; saving: string | null; error: string | null } // saving: "out" ya da tür id'si
  | { kind: "error"; message: string };

// Telefon kamerasıyla okutulan QR bu sayfayı açar: girişi ve moladan dönüşü tek adımda yapar;
// içerideki kişiye molaya mı çıkışa mı diye sorar (seçilene kadar hiçbir şey yazılmaz).
// Kimlik oturumdan gelir; kod 40 sn'den eskiyse backend reddeder (yeniden okut).
export default function QrScan({ branchId, token, breakTypes }: { branchId: string | null; token: string | null; breakTypes: BreakTypeDto[] }) {
  const router = useRouter();
  const [state, setState] = useState<State>(
    branchId && token ? { kind: "working" } : { kind: "error", message: "Geçersiz QR bağlantısı. Şubedeki kodu yeniden okut." },
  );
  const [pulse, setPulse] = useState<MyPulseDto | null>(null);
  const started = useRef(false);

  const lock = useRef(false);

  function finish(result: ScanResultDto) {
    if (result.action === "choose") return setState({ kind: "choose", ticket: result.ticket!, saving: null, error: null });
    setState({ kind: "done", result });
    if (result.action === "out") fetchMyPulse().then(setPulse).catch(() => {}); // soru gelmese de çıkış yapıldı
  }

  const message = (err: unknown) => (err instanceof Error ? err.message : "İşlem yapılamadı.");

  useEffect(() => {
    if (!branchId || !token || started.current) return;
    started.current = true; // geliştirme modunda çift çalışmasın: ikinci istek "zaten açık kayıt" hatası verirdi
    scanClock(branchId, { token })
      .then(finish)
      .catch((err) => setState({ kind: "error", message: message(err) }));
  }, [branchId, token]);

  async function choose(ticket: string, action: ClockChoice, breakTypeId?: string) {
    if (lock.current || !branchId) return;
    lock.current = true;
    setState({ kind: "choose", ticket, saving: breakTypeId ?? action, error: null });
    try {
      finish(await scanClock(branchId, { ticket, action, breakTypeId }));
    } catch (err) {
      setState({ kind: "choose", ticket, saving: null, error: message(err) });
      router.refresh(); // tür kaldırılmış olabilir
    } finally {
      lock.current = false;
    }
  }

  if (state.kind === "done") {
    const { action, at, isLate, lateLeaveMinutes, breakMinutes } = state.result;
    const line =
      action === "break" ? "İyi dinlenmeler."
      : action === "back" ? (breakMinutes === null ? "İyi çalışmalar." : `Molan ${formatDuration(breakMinutes)} sürdü.`)
      : isLate ? "Geç giriş olarak kaydedildi." : action === "in" ? "İyi çalışmalar." : "Eline sağlık.";
    return (
      <main className="mx-auto flex min-h-dvh w-full max-w-sm flex-col justify-center gap-4 px-4 py-6">
        <Card className="w-full animate-rise-in overflow-hidden">
          <div role="status" className="flex flex-col items-center bg-espresso px-6 pb-6 pt-8 text-center text-foam">
            <span className="grid size-14 place-items-center rounded-full bg-success text-white">
              <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="size-7">
                <path pathLength="1" className="ui-draw" d="M5 12.5l4.5 4.5L19 7.5" />
              </svg>
            </span>
            {/* Dönüşün süresi alttaki satırda. */}
            <h1 className="mt-4 text-title">{scanNotice({ action, breakMinutes: null })}</h1>
            <RollingClock time={formatTime(at)} className="text-[4.5rem]" />
            <p className="text-sm text-latte">{line}</p>
            {lateLeaveMinutes != null && <p className="mt-1 text-balance text-sm text-accent-soft">{waitingText(lateLeaveMinutes)}.</p>}
          </div>
          <div className="p-4">
            <ButtonLink href="/" variant="secondary" size="lg" fullWidth>
              Ana sayfa
            </ButtonLink>
          </div>
        </Card>
        {pulse && <PulseCard pulse={pulse} />}
      </main>
    );
  }

  if (state.kind === "choose" && isExpiredScan(state.error))
    return (
      <main className="mx-auto flex min-h-dvh w-full max-w-sm flex-col justify-center gap-4 px-4 py-6">
        <Card className="w-full animate-rise-in">
          <div role="alert" className="flex flex-col items-center gap-3 p-8 text-center">
            <TriangleAlert aria-hidden="true" className="size-10 text-warning" />
            <h1 className="text-heading text-ink">Süre doldu</h1>
            <p className="text-sm text-muted">Henüz kaydedilmedi. Şubedeki ekrandaki kodu yeniden okut.</p>
            <ButtonLink href="/" variant="secondary" size="lg" fullWidth className="mt-2">
              Ana sayfa
            </ButtonLink>
          </div>
        </Card>
      </main>
    );

  if (state.kind === "choose")
    return (
      <main className="mx-auto flex min-h-dvh w-full max-w-sm flex-col justify-center gap-4 px-4 py-6">
        <Card className="w-full animate-rise-in">
          <div className="space-y-4 p-6">
            <div className="text-center">
              <h1 className="text-heading text-ink">Henüz kaydedilmedi</h1>
              <p className="mt-1 text-sm text-muted">Molaya mı çıkıyorsun, işin mi bitti?</p>
            </div>
            {state.error && <Alert tone="danger">{state.error}</Alert>}
            <ChoiceButtons types={breakTypes} loading={state.saving} busy={state.saving !== null} onChoose={(a, id) => void choose(state.ticket, a, id)} />
          </div>
        </Card>
        <Link href="/" className="text-center text-sm text-ink underline underline-offset-2">
          Ana sayfa
        </Link>
      </main>
    );

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-sm flex-col justify-center gap-4 px-4 py-6">
      <Card className="w-full">
        <div className="flex flex-col items-center gap-3 p-8 text-center" role="status" aria-live="polite">
          {state.kind === "working" && (
            <>
              <Spinner />
              <p className="text-sm text-muted">Kaydediliyor</p>
            </>
          )}
          {state.kind === "error" && (
            <>
              <TriangleAlert aria-hidden="true" className="size-10 text-danger" />
              <h1 className="text-heading text-ink">İşlem yapılamadı</h1>
              <p className="text-sm text-muted">{state.message}</p>
              <p className="text-xs text-muted">
                Kod 10 saniyede bir değişir. Şubedeki ekrandan yeniden okut.
              </p>
              <Link href="/" className="mt-2 text-sm text-ink underline underline-offset-2">
                Ana sayfa
              </Link>
            </>
          )}
        </div>
      </Card>
    </main>
  );
}
