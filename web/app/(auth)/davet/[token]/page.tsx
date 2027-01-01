"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { KVKK_MISSING, KVKK_VERSION } from "@/lib/kvkk";
import { afterLogin } from "@/lib/device-cleanup";
import { MIN_PASSWORD, PASSWORD_HINT, PASSWORD_SHORT } from "@/lib/password";
import { KvkkCheck } from "@/components/shell/KvkkCheck";
import { AuthShell } from "@/components/shell/AuthShell";
import { Alert, Button, ButtonLink, Field, Input, PasswordInput, Spinner } from "@/components/ui";

type Info = { fullName: string; businessName: string; asksEmail: boolean; email: string | null };
type Load = { state: "loading" } | { state: "invalid" } | { state: "failed" } | { state: "ready"; info: Info };

// Davet kabulü: e-postadaki bağlantıdan ya da yöneticinin gösterdiği koddan gelinir, kişi şifresini
// KENDİ belirler (yönetici hiç görmez). Koddan gelen e-postasını da kendi yazar.
// Başarıda hesap aktifleşir ve oturum açılır → doğrudan kendi ekranına gider.
export default function AcceptInvitePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = use(params);
  const router = useRouter();
  const [load, setLoad] = useState<Load>({ state: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [passwordAgain, setPasswordAgain] = useState("");
  // Zorunlu; okunan metnin sürümü sunucuda tarihiyle kaydedilir.
  const [kvkkRead, setKvkkRead] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState<"signed-in" | "login" | null>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const res = await fetch("/api/auth/invite-info", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token }),
        });
        if (res.status === 400) {
          if (alive) setLoad({ state: "invalid" });
          return;
        }
        if (!res.ok) throw new Error();
        const info = (await res.json()) as Info;
        if (!alive) return;
        setEmail(info.email ?? "");
        setLoad({ state: "ready", info });
      } catch {
        if (alive) setLoad({ state: "failed" });
      }
    })();
    return () => { alive = false; };
  }, [token, attempt]);

  if (load.state !== "ready") {
    return (
      <AuthShell title="Ekibine katıl">
        {load.state === "loading" ? (
          <div role="status" className="flex justify-center py-6">
            <Spinner />
            <span className="sr-only">Davet okunuyor</span>
          </div>
        ) : load.state === "invalid" ? (
          <div className="space-y-4">
            <Alert tone="warning">Davet geçersiz ya da süresi dolmuş. Yöneticinden yenisini iste.</Alert>
            <ButtonLink href="/login" variant="secondary" size="lg" fullWidth>Girişe git</ButtonLink>
          </div>
        ) : (
          <div className="space-y-4">
            <Alert tone="danger">Davet okunamadı. Bağlantını kontrol edip yeniden dene.</Alert>
            <Button type="button" size="lg" fullWidth onClick={() => { setLoad({ state: "loading" }); setAttempt((n) => n + 1); }}>
              Yeniden dene
            </Button>
            <p className="text-center text-sm"><Link href="/login" className="font-medium text-ink underline underline-offset-4">Girişe git</Link></p>
          </div>
        )}
      </AuthShell>
    );
  }

  const { info } = load;

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (info.asksEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError("Geçerli bir e-posta gir.");
      return;
    }
    if (password.length < MIN_PASSWORD) {
      setError(PASSWORD_SHORT);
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
        body: JSON.stringify({ token, password, kvkkVersion: KVKK_VERSION, email: info.asksEmail ? email.trim() : undefined }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        setError(body?.title ?? "Davet kabul edilemedi.");
        return;
      }
      const { signedIn } = (await res.json()) as { signedIn: boolean };
      setDone(signedIn ? "signed-in" : "login");
      if (signedIn) await afterLogin();
      // Kısa onay gösterip geç (link tek kullanımlık, geri dönüş yok).
      setTimeout(() => {
        router.replace(signedIn ? "/" : "/login");
        router.refresh();
      }, 1200);
    } catch {
      setError("Sunucuya ulaşılamadı.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthShell
      title={`${info.businessName} ekibine katıl`}
      description={`Merhaba ${info.fullName}. ${info.asksEmail ? "E-postanı yaz, şifreni belirle" : "Şifreni belirle"}, hesabın hazır olsun.`}
    >
      <form noValidate onSubmit={onSubmit} className="space-y-4">
        {error && <Alert tone="danger">{error}</Alert>}
        {done && <Alert tone="success">{done === "signed-in" ? "Hesabın hazır, açılıyor." : "Hesabın hazır. Şimdi giriş yap."}</Alert>}

        {info.asksEmail && (
          <Field label="E-posta" htmlFor="email" hint="Giriş yaparken bunu kullanacaksın.">
            <Input
              id="email"
              type="email"
              required
              autoComplete="username email"
              controlSize="lg"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </Field>
        )}

        <Field label="Şifre" htmlFor="password" hint={PASSWORD_HINT}>
          <PasswordInput
            id="password"
            required
            autoComplete="new-password"
            controlSize="lg"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </Field>

        <Field label="Şifre (tekrar)" htmlFor="passwordAgain">
          <PasswordInput
            id="passwordAgain"
            required
            autoComplete="new-password"
            controlSize="lg"
            value={passwordAgain}
            onChange={(e) => setPasswordAgain(e.target.value)}
          />
        </Field>

        <KvkkCheck checked={kvkkRead} onChange={setKvkkRead} />

        <Button type="submit" size="lg" fullWidth loading={loading} disabled={done !== null}>
          Hesabı aç
        </Button>
      </form>
    </AuthShell>
  );
}
