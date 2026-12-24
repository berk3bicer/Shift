"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { CircleCheck, LogIn, LogOut, TriangleAlert } from "lucide-react";
import { fetchMyPulse, scanClock } from "@/lib/api-client";
import { formatTime } from "@/lib/date";
import type { MyPulseDto } from "@/lib/types";
import { ButtonLink, Card, Spinner } from "@/components/ui";
import PulseCard from "@/components/pulse/PulseCard";

type State =
  | { kind: "working" }
  | { kind: "done"; action: "in" | "out"; at: string; isLate: boolean }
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
        setState({ kind: "done", action: r.action, at: r.at, isLate: r.isLate });
        if (r.action === "out") fetchMyPulse().then(setPulse).catch(() => {}); // soru gelmese de çıkış yapıldı
      })
      .catch((err) =>
        setState({ kind: "error", message: err instanceof Error ? err.message : "İşlem yapılamadı." }),
      );
  }, [branchId, token]);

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
          {state.kind === "done" && (
            <>
              <CircleCheck aria-hidden="true" className="size-10 text-success" />
              <h1 className="text-heading text-ink">
                {state.action === "in" ? "Giriş yapıldı" : "Çıkış yapıldı"}
              </h1>
              <p className="flex items-center gap-1.5 text-sm text-muted">
                {state.action === "in" ? <LogIn aria-hidden="true" className="size-4" /> : <LogOut aria-hidden="true" className="size-4" />}
                Saat {formatTime(state.at)}
              </p>
              {state.isLate && <p className="text-sm text-warning-ink">Geç giriş olarak kaydedildi.</p>}
              <ButtonLink href="/" className="mt-2" variant="secondary">
                Ana sayfa
              </ButtonLink>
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
      {pulse && <PulseCard pulse={pulse} />}
    </main>
  );
}
