"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ApiClientError, createInviteCode, fetchStaffMember } from "@/lib/api-client";
import { qrImage } from "@/lib/qr-image";
import { Alert, Button, Modal, ModalBody, ModalFooter, Spinner } from "@/components/ui";

const LIFE_MS = 15 * 60_000; // sunucudaki kod süresi

type Code = { image: string; deadline: number };

// Yüz yüze katılım kodu: kişi kendi telefonuyla okutur. Açıkken hesabın açılıp açılmadığına bakılır.
export default function InviteCodeModal({ userId, fullName, onClose }: { userId: string; fullName: string; onClose: () => void }) {
  const router = useRouter();
  const [attempt, setAttempt] = useState(0);
  const [code, setCode] = useState<Code | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [joined, setJoined] = useState(false);
  // Aynı deneme için tek istek: ikinci kod birinciyi geçersiz kılar.
  const request = useRef<Promise<Code> | null>(null);

  useEffect(() => {
    let alive = true;
    request.current ??= createInviteCode(userId).then(({ url, expiresAt }) => {
      // Cihaz saati kaymışsa süre baştan sayılır; kod az önce üretildi.
      const left = Date.parse(expiresAt) - Date.now();
      return { image: qrImage(url), deadline: Date.now() + (left > 60_000 && left <= LIFE_MS ? left : LIFE_MS) };
    });
    request.current.then(
      (next) => { if (alive) { setNow(Date.now()); setCode(next); } },
      (e) => { if (alive) setError(e instanceof ApiClientError ? e.message : "Sunucuya ulaşılamadı."); },
    );
    return () => { alive = false; };
  }, [userId, attempt]);

  function renew() {
    request.current = null;
    setCode(null);
    setError(null);
    setAttempt((n) => n + 1);
  }

  const seconds = code ? Math.max(0, Math.ceil((code.deadline - now) / 1000)) : 0;
  const expired = !!code && seconds === 0;
  const ticking = !!code && !expired && !joined;

  useEffect(() => {
    if (!ticking) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [ticking]);

  useEffect(() => {
    if (joined) return;
    let alive = true;
    let busy = false;
    const timer = setInterval(async () => {
      if (document.hidden || busy) return;
      busy = true;
      const member = await fetchStaffMember(userId).catch(() => null); // bağlantı koptuysa bir sonrakinde
      busy = false;
      if (alive && member?.isActive) {
        setJoined(true);
        router.refresh();
      }
    }, 4000);
    return () => { alive = false; clearInterval(timer); };
  }, [userId, joined, router]);

  return (
    <Modal title={`${fullName} için davet kodu`} onClose={onClose}>
      <ModalBody>
        {joined ? (
          <Alert tone="success">{fullName} hesabını açtı.</Alert>
        ) : error ? (
          <Alert tone="danger">{error}</Alert>
        ) : expired ? (
          <p role="status" className="py-6 text-center text-sm text-ink">Kodun süresi doldu.</p>
        ) : (
          <>
            {/* Kodun çevresinde en az dört noktalık beyaz boşluk kalır. */}
            <div className="mx-auto flex aspect-square w-full max-w-80 items-center justify-center rounded-xl border border-line bg-surface p-8">
              {code ? (
                // eslint-disable-next-line @next/next/no-img-element -- data URL, optimizasyon gereksiz
                <img src={code.image} alt={`${fullName} için davet QR kodu`} className="size-full" />
              ) : (
                <Spinner />
              )}
            </div>
            <p className="text-center text-sm text-ink-soft">Kişi kendi telefonunun kamerasıyla okutsun. E-postasını ve şifresini kendi yazar.</p>
            {code && (
              <p className="text-center text-[13px] tabular-nums text-muted">
                {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")} geçerli
              </p>
            )}
          </>
        )}
      </ModalBody>
      <ModalFooter>
        <Button type="button" variant="secondary" onClick={onClose}>Kapat</Button>
        {!joined && error && <Button type="button" onClick={renew}>Yeniden dene</Button>}
        {!joined && !error && expired && <Button type="button" onClick={renew}>Yeni kod</Button>}
      </ModalFooter>
    </Modal>
  );
}
