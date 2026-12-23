"use client";

import { use, useState } from "react";
import { useRouter } from "next/navigation";
import { KVKK_MISSING, KVKK_VERSION } from "@/lib/kvkk";
import { KvkkCheck } from "@/components/shell/KvkkCheck";
import { AuthShell } from "@/components/shell/AuthShell";
import { Alert, Button, Field, Input } from "@/components/ui";

// Davet kabulü: e-postadaki linkten gelinir, personel şifresini KENDİ belirler
// (yönetici hiç görmez). Başarıda hesap aktifleşir → login'e yönlendiririz.
export default function AcceptInvitePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = use(params);
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [passwordAgain, setPasswordAgain] = useState("");
  // Zorunlu; okunan metnin sürümü sunucuda tarihiyle kaydedilir.
  const [kvkkRead, setKvkkRead] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    // Backend AcceptInviteValidator ile aynalı: en az 6 karakter.
    if (password.length < 6) {
      setError("Şifre en az 6 karakter olmalı.");
      return;
    }
    if (password !== passwordAgain) {
      setError("Şifreler aynı değil.");
      return;
    }
    if (!kvkkRead) {
      setError(KVKK_MISSING);
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/auth/accept-invite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password, kvkkVersion: KVKK_VERSION }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        setError(body?.title ?? "Davet kabul edilemedi.");
        return;
      }
      setDone(true);
      // Kısa onay gösterip login'e geç (link tek kullanımlık — geri dönüş yok).
      setTimeout(() => router.replace("/login"), 1500);
    } catch {
      setError("Sunucuya ulaşılamadı.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthShell title="Ekibine katıl" description="Davet edildin. Şifreni belirle, hesabın hazır olsun.">
      <form onSubmit={onSubmit} className="space-y-4">
        {error && <Alert tone="danger">{error}</Alert>}
        {done && <Alert tone="success">Hesabın aktif. Girişe yönlendiriliyorsun…</Alert>}

        <Field label="Şifre" htmlFor="password" hint="En az 6 karakter.">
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

        <Field label="Şifre (tekrar)" htmlFor="passwordAgain">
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

        <KvkkCheck checked={kvkkRead} onChange={setKvkkRead} />

        <Button type="submit" size="lg" fullWidth loading={loading} disabled={done}>
          Hesabı aç
        </Button>
      </form>
    </AuthShell>
  );
}
