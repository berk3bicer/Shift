"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AuthShell } from "@/components/shell/AuthShell";
import { Alert, Button, Field, Input } from "@/components/ui";

// Kurucunun girişi. İşletme hesapları burada çalışmaz.
export default function AdminLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/yonetim/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        setError(body?.title ?? "Giriş başarısız.");
        return;
      }
      router.replace("/yonetim");
      router.refresh();
    } catch {
      setError("Sunucuya ulaşılamadı.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthShell plain title="Yönetim girişi" description="Bu ekran yalnız Shiftle yönetimi içindir.">
      <form onSubmit={onSubmit} className="space-y-4">
        {error && <Alert tone="danger">{error}</Alert>}
        <Field label="E-posta" htmlFor="email">
          <Input id="email" type="email" required autoComplete="username" controlSize="lg" value={email} onChange={(e) => setEmail(e.target.value)} />
        </Field>
        <Field label="Şifre" htmlFor="password">
          <Input id="password" type="password" required autoComplete="current-password" controlSize="lg" value={password} onChange={(e) => setPassword(e.target.value)} />
        </Field>
        <Button type="submit" size="lg" fullWidth loading={loading}>
          Giriş yap
        </Button>
      </form>
    </AuthShell>
  );
}
