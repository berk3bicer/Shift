"use client";

import { use, useState } from "react";
import { useRouter } from "next/navigation";
import { AuthShell } from "@/components/shell/AuthShell";
import { Alert, Button, Field, Input } from "@/components/ui";

// Şifre sıfırlama: e-postadaki linkten gelinir (link 1 saat geçerli, tek kullanım).
export default function ResetPasswordPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = use(params);
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [passwordAgain, setPasswordAgain] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    // Backend ResetPasswordValidator ile aynalı: en az 6 karakter.
    if (password.length < 6) {
      setError("Şifre en az 6 karakter olmalı.");
      return;
    }
    if (password !== passwordAgain) {
      setError("Şifreler aynı değil.");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, newPassword: password }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        setError(body?.title ?? "Şifre sıfırlanamadı.");
        return;
      }
      setDone(true);
      setTimeout(() => router.replace("/login"), 1500);
    } catch {
      setError("Sunucuya ulaşılamadı.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthShell title="Yeni şifre belirle" description="Hesabın için yeni bir şifre seç.">
      <form onSubmit={onSubmit} className="space-y-4">
        {error && <Alert tone="danger">{error}</Alert>}
        {done && <Alert tone="success">Şifren güncellendi. Girişe yönlendiriliyorsun…</Alert>}

        <Field label="Yeni şifre" htmlFor="password" hint="En az 6 karakter.">
          <Input
            id="password"
            type="password"
            required
            autoComplete="new-password"
            controlSize="lg"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </Field>

        <Field label="Yeni şifre (tekrar)" htmlFor="passwordAgain">
          <Input
            id="passwordAgain"
            type="password"
            required
            autoComplete="new-password"
            controlSize="lg"
            value={passwordAgain}
            onChange={(e) => setPasswordAgain(e.target.value)}
          />
        </Field>

        <Button type="submit" size="lg" fullWidth loading={loading} disabled={done}>
          Şifreyi güncelle
        </Button>
      </form>
    </AuthShell>
  );
}
