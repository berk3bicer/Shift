"use client";

import { useState } from "react";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { ApiClientError, resendVerification } from "@/lib/api-client";

// E-posta doğrulanana kadar sahibe gösterilir; ekip daveti o zamana kadar kapalıdır.
export function VerifyEmailNotice({ email }: { email: string }) {
  const [state, setState] = useState<"idle" | "sending" | "sent">("idle");
  const [error, setError] = useState<string | null>(null);

  async function resend() {
    setState("sending");
    setError(null);
    try {
      await resendVerification();
      setState("sent");
    } catch (e) {
      setError(e instanceof ApiClientError ? e.message : "E-posta gönderilemedi. Tekrar dene.");
      setState("idle");
    }
  }

  return (
    <Alert tone={error ? "danger" : "info"} title="E-postanı doğrula">
      <p className="break-words">
        {error ??
          (state === "sent"
            ? `Yeni bağlantıyı ${email} adresine gönderdik. Gelmediyse spam (istenmeyen) klasörüne de bak.`
            : `${email} adresine bir bağlantı gönderdik. Doğrulayana kadar ekibini davet edemezsin.`)}
      </p>
      {state !== "sent" && (
        <Button type="button" variant="secondary" size="sm" className="mt-2.5" loading={state === "sending"} onClick={resend}>
          Yeniden gönder
        </Button>
      )}
    </Alert>
  );
}
