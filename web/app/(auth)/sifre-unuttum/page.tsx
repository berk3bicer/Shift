"use client";

import { useState } from "react";
import Link from "next/link";
import { AuthShell, authLinkClass } from "@/components/shell/AuthShell";
import { Alert, Button, Field, Input } from "@/components/ui";

// Şifremi unuttum: e-posta girilir, backend kayıtlıysa sıfırlama linki yollar.
// Cevap her durumda aynı ("varsa gönderildi") — e-posta sistemde var mı bilgisi sızmaz.
export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError("Geçerli bir e-posta gir.");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        setError(body?.title ?? "İstek gönderilemedi.");
        return;
      }
      setSent(true);
    } catch {
      setError("Sunucuya ulaşılamadı.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthShell
      title="Şifreni sıfırla"
      description="E-posta adresini yaz, sana bir sıfırlama bağlantısı gönderelim."
      footer={
        <Link href="/login" className={authLinkClass}>
          Girişe dön
        </Link>
      }
    >
      <form noValidate onSubmit={onSubmit} className="space-y-4">
        {error && <Alert tone="danger">{error}</Alert>}

        {sent ? (
          <Alert tone="success">
            E-posta adresin kayıtlıysa sıfırlama bağlantısı gönderildi. Birkaç dakikada gelmezse spam (istenmeyen) klasörüne de bak.
          </Alert>
        ) : (
          <>
            <Field label="E-posta" htmlFor="email">
              <Input
                id="email"
                type="email"
                required
                autoComplete="email"
                controlSize="lg"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="ad@isletme.com"
              />
            </Field>
            <Button type="submit" size="lg" fullWidth loading={loading}>
              Sıfırlama bağlantısı gönder
            </Button>
          </>
        )}
      </form>
    </AuthShell>
  );
}
