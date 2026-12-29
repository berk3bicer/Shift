"use client";

import { useState } from "react";
import { enablePush } from "@/lib/push-client";
import { LEGAL_VERSION, PUSH_CONSENT_DOC } from "@/lib/legal-content";
import LegalReader from "./LegalReader";

/** Telefon bildirimini açmadan önce ayrı açık rıza: metin sonuna kadar okunur, kutu işaretlenir, sürüm sunucuya yazılır. */
export default function PushConsentDialog({ onClose, onDone }: { onClose: () => void; onDone?: () => void }) {
  const [read, setRead] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <LegalReader
      doc={PUSH_CONSENT_DOC}
      alreadyRead={read}
      onRead={() => setRead(true)}
      onClose={onClose}
      consent={{
        statement: "Yukarıdaki metni okudum. Telefon bildirimlerimin yurt dışındaki bildirim servisinden geçmesine açık rıza veriyorum.",
        confirmLabel: "Rıza veriyorum ve aç",
        error,
        onConfirm: async () => {
          setError(null);
          try {
            await enablePush(LEGAL_VERSION);
            onDone?.();
            onClose();
          } catch {
            setError("Bildirim açılamadı. Bağlantını kontrol edip tekrar dene.");
          }
        },
      }}
    />
  );
}
