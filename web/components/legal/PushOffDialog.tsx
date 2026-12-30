"use client";

import { useState } from "react";
import { disablePush, snoozePush } from "@/lib/push-client";
import { Alert, Button, Modal, ModalBody } from "@/components/ui";

/** Telefon bildirimini kapatırken iki ayrı seçim: yalnız bu cihaz (rıza sürer) ya da rızayı geri almak. */
export default function PushOffDialog({ onClose }: { onClose: () => void }) {
  const [busy, setBusy] = useState<"device" | "consent" | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function turnOff(everywhere: boolean) {
    setError(null);
    setBusy(everywhere ? "consent" : "device");
    try {
      await disablePush(everywhere);
      snoozePush(); // kendisi kapattı, ana sayfada hemen yeniden sorulmasın
      onClose();
    } catch {
      setError("Kapatılamadı. İnternetini kontrol edip tekrar dene.");
      setBusy(null);
    }
  }

  return (
    <Modal
      title="Telefon bildirimi kapansın mı?"
      description="Kapatırsan bildirimleri uygulamanın içinde görmeye devam edersin."
      onClose={onClose}
      dismissible={busy === null}
    >
      <ModalBody>
        {error && <Alert tone="danger">{error}</Alert>}
        <div>
          <Button type="button" variant="secondary" fullWidth loading={busy === "device"} disabled={busy !== null} onClick={() => turnOff(false)}>
            Yalnız bu cihazda kapat
          </Button>
          <p className="mt-1 text-[13px] text-muted">Rızan sürer, öteki cihazların bildirim almaya devam eder.</p>
        </div>
        <div>
          <Button type="button" variant="secondary" fullWidth loading={busy === "consent"} disabled={busy !== null} onClick={() => turnOff(true)}>
            Rızamı geri al
          </Button>
          <p className="mt-1 text-[13px] text-muted">Bütün cihazlarında kapanır.</p>
        </div>
      </ModalBody>
    </Modal>
  );
}
