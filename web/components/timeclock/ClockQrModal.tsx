"use client";

import { useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import { fetchClockQr, ApiClientError } from "@/lib/api-client";
import { clockQrUrl } from "@/lib/clock-qr";
import { Alert, Button, Modal, ModalBody, ModalFooter } from "@/components/ui";

// Şubenin dönen giriş-çıkış QR'ı. Kod her ~20 sn'de değişir; ekran görüntüsüyle uzaktan giriş
// yapılamaz. Bu pencere şubedeki tablette/ekranda açık bırakılır. İçerik: panelin /qr adresi +
// şube + imzalı kod → personel uygulamadan (ClockScanner) ya da telefon kamerasıyla okutur.
export default function ClockQrModal({
  branchId,
  branchName,
  onClose,
}: {
  branchId: string;
  branchName: string;
  onClose: () => void;
}) {
  const [dataUrl, setDataUrl] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const expiresAt = useRef(0);

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    async function refresh() {
      try {
        const qr = await fetchClockQr(branchId);
        const url = clockQrUrl(window.location.origin, { branchId, token: qr.token });
        const img = await QRCode.toDataURL(url, { margin: 2, width: 560, errorCorrectionLevel: "M" });
        if (cancelled) return;
        setDataUrl(img);
        setError(null);
        expiresAt.current = Date.now() + qr.secondsLeft * 1000;
        // Süre dolmadan 1 sn önce yenile: ekranda her zaman geçerli kod dursun.
        timer = setTimeout(refresh, Math.max(1000, qr.secondsLeft * 1000 - 1000));
      } catch (err) {
        if (cancelled) return;
        setError(err instanceof ApiClientError ? err.message : "QR kodu yenilenemedi.");
        timer = setTimeout(refresh, 4000);
      }
    }
    refresh();

    const tick = setInterval(() => {
      setSecondsLeft(Math.max(0, Math.ceil((expiresAt.current - Date.now()) / 1000)));
    }, 250);

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
      clearInterval(tick);
    };
  }, [branchId]);

  return (
    <Modal
      title="Giriş-çıkış QR kodu"
      description={`${branchName}. Personel uygulamada Giriş / Çıkış ekranından ya da telefon kamerasıyla okutur; kod 20 saniyede bir değişir.`}
      onClose={onClose}
      size="md"
    >
      <ModalBody>
        {error && <Alert tone="danger">{error}</Alert>}
        <div className="mx-auto flex aspect-square w-full max-w-xs items-center justify-center rounded-lg border border-line bg-white p-2">
          {dataUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- data URL, optimizasyon gereksiz
            <img src={dataUrl} alt="Giriş-çıkış QR kodu" className="size-full" />
          ) : (
            <p className="text-sm text-muted">Kod hazırlanıyor</p>
          )}
        </div>
        <div className="mx-auto h-1 w-full max-w-xs overflow-hidden rounded-full bg-subtle" aria-hidden="true">
          <div
            className="h-full origin-left rounded-full bg-primary transition-transform duration-300 ease-linear"
            style={{ transform: `scaleX(${Math.min(1, secondsLeft / 20)})` }}
          />
        </div>
        <p className="text-center text-xs text-muted" aria-live="off">
          Yenilenmesine {secondsLeft} sn
        </p>
      </ModalBody>
      <ModalFooter>
        <Button type="button" variant="secondary" onClick={onClose}>
          Kapat
        </Button>
      </ModalFooter>
    </Modal>
  );
}
