"use client";

import { use, useState } from "react";
import { AuthShell } from "@/components/shell/AuthShell";
import { Alert, Button, ButtonLink } from "@/components/ui";

// E-postadaki bağlantı. Onay düğmeyle verilir: posta kutusu tarayıcıları bağlantıyı kendiliğinden
// açar, sayfa açılışında doğrulasaydık tek kullanımlık bağlantıyı onlar tüketirdi.
export default function VerifyEmailPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params);
  const [state, setState] = useState<"idle" | "loading" | "done">("idle");
  const [error, setError] = useState<string | null>(null);

  async function verify() {
    setState("loading");
    setError(null);
    try {
      const res = await fetch("/api/auth/verify-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });
      if (res.ok) return setState("done");
      const body = await res.json().catch(() => null);
      setError(body?.title ?? "E-posta doğrulanamadı.");
    } catch {
      setError("Sunucuya ulaşılamadı.");
    }
    setState("idle");
  }

  return (
    <AuthShell
      title={state === "done" ? "E-postan doğrulandı" : "E-postanı doğrula"}
      description={state === "done" ? "Artık ekibini davet edebilirsin." : "Bu adresin sana ait olduğunu onayla."}
    >
      <div className="space-y-4">
        {error && <Alert tone="danger">{error}</Alert>}
        {state === "done" ? (
          <ButtonLink href="/" size="lg" fullWidth>
            Panele git
          </ButtonLink>
        ) : (
          <Button type="button" size="lg" fullWidth loading={state === "loading"} onClick={verify}>
            E-postamı doğrula
          </Button>
        )}
      </div>
    </AuthShell>
  );
}
