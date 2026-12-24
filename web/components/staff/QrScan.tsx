"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { TriangleAlert } from "lucide-react";
import { fetchMyPulse, scanClock } from "@/lib/api-client";
import { waitingText } from "@/lib/clock-source";
import { formatTime } from "@/lib/date";
import type { MyPulseDto } from "@/lib/types";
import { ButtonLink, Card, Spinner } from "@/components/ui";
import PulseCard from "@/components/pulse/PulseCard";
import RollingClock from "@/components/timeclock/RollingClock";

type State =
  | { kind: "working" }
  | { kind: "done"; action: "in" | "out"; at: string; isLate: boolean; lateLeaveMinutes: number | null }
  | { kind: "error"; message: string };

// Telefon kamerasıyla okutulan QR bu sayfayı açar: giriş/çıkışı tek adımda yapar.
// Kimlik oturumdan gelir; kod 40 sn'den eskiyse backend reddeder (yeniden okut).
export default function QrScan({ branchId, token }: { branchId: string | null; token: string | null }) {
  const [state, setState] = useState<State>(
    branchId && token ? { kind: "working" } : { kind: "error", message: "Geçersiz QR bağlantısı. Şubedeki kodu yeniden okut." },
  );
  const [pulse, setPulse] = useState<MyPulseDto | null>(null);
  const started = useRef(false);

  useEffect(() => {
    if (!branchId || !token || started.current) return;
    started.current = true; // geliştirme modunda çift çalışmasın: ikinci istek "zaten açık kayıt" hatası verirdi
    scanClock(branchId, token)
      .then((r) => {
        setState({ kind: "done", action: r.action, at: r.at, isLate: r.isLate, lateLeaveMinutes: r.lateLeaveMinutes });
        if (r.action === "out") fetchMyPulse().then(setPulse).catch(() => {}); // soru gelmese de çıkış yapıldı
      })
      .catch((err) =>
        setState({ kind: "error", message: err instanceof Error ? err.message : "İşlem yapılamadı." }),
      );
  }, [branchId, token]);

  if (state.kind === "done")
    return (
      <main className="mx-auto flex min-h-dvh w-full max-w-sm flex-col justify-center gap-4 px-4 py-6">
        <Card className="w-full animate-rise-in overflow-hidden">
          <div role="status" className="flex flex-col items-center bg-espresso px-6 pb-6 pt-8 text-center text-foam">
            <span className="grid size-14 place-items-center rounded-full bg-success text-white">
              <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="size-7">
                <path pathLength="1" className="ui-draw" d="M5 12.5l4.5 4.5L19 7.5" />
              </svg>
            </span>
            <h1 className="mt-4 text-title">{state.action === "in" ? "Giriş yapıldı" : "Çıkış yapıldı"}</h1>
            <RollingClock time={formatTime(state.at)} className="text-[4.5rem]" />
            <p className="text-sm text-latte">{state.isLate ? "Geç giriş olarak kaydedildi." : state.action === "in" ? "İyi çalışmalar." : "Eline sağlık."}</p>
            {state.lateLeaveMinutes != null && <p className="mt-1 text-balance text-sm text-accent-soft">{waitingText(state.lateLeaveMinutes)}.</p>}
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
                Kod 20 saniyede bir değişir. Şubedeki ekrandan yeniden okut.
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
