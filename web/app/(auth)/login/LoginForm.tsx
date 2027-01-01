"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { AuthShell, authLinkClass } from "@/components/shell/AuthShell";
import { ArrowLeft } from "lucide-react";
import { Alert, Button, ButtonLink, Field, Input, PasswordInput } from "@/components/ui";
import { afterLogin, clearCachedPages } from "@/lib/device-cleanup";
import { MARKETING_URL } from "@/lib/config";

// isScreen: bu cihaz bir şube ekranı; yanlışlıkla buraya gelen koda dönebilsin.
export default function LoginForm({ isScreen, closingScreen }: { isScreen: boolean; closingScreen: boolean }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Giriş ekranına düşen cihazda oturum yoktur (çıkış, süre dolması, başka yerden kapatma):
  // önceki kişinin bağlantısız görünen sayfaları da silinir.
  useEffect(() => {
    void clearCachedPages().catch(() => {});
  }, []);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!email.trim() || !password) {
      setError("E-postanı ve şifreni yaz.");
      return;
    }
    setLoading(true);
    try {
      // BFF login: token httpOnly cookie'ye yazılır (tarayıcı JS görmez).
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        setError(body?.title ?? "Giriş başarısız.");
        return;
      }
      await afterLogin();
      // Cookie set edildi; köke geç — server tarafı role göre yönlendirir
      // (yönetici → /dashboard, Staff → /today).
      router.replace(closingScreen ? "/ekran?kapat=1" : "/");
      router.refresh();
    } catch {
      setError("Sunucuya ulaşılamadı.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthShell
      title="Giriş yap"
      description={closingScreen ? "Şube ekranını yalnız yönetici kapatabilir. Girince kapatma onayı çıkar." : "Shiftle hesabınla devam et."}
      footer={
        isScreen ? (
          <ButtonLink href="/ekran" variant="secondary" leftIcon={<ArrowLeft />}>
            Şube ekranına dön
          </ButtonLink>
        ) : (
          <>
            Hesabın yok mu?{" "}
            <Link href="/register" className={authLinkClass}>
              İşletmeni kaydet
            </Link>
          </>
        )
      }
    >
      <form noValidate onSubmit={onSubmit} className="space-y-4">
        {error && <Alert tone="danger">{error}</Alert>}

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

        <div className="space-y-1.5">
          <Field label="Şifre" htmlFor="password">
            <PasswordInput
              id="password"
              required
              autoComplete="current-password"
              controlSize="lg"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Şifren"
            />
          </Field>
          <div className="text-right">
            <Link href="/sifre-unuttum" className="text-[13px] text-muted underline-offset-4 hover:text-ink hover:underline">
              Şifremi unuttum
            </Link>
          </div>
        </div>

        <Button type="submit" size="lg" fullWidth loading={loading}>
          Giriş yap
        </Button>

        <p className="text-center">
          <a href={`${MARKETING_URL}/kvkk`} target="_blank" rel="noopener noreferrer" className="text-[13px] text-muted underline-offset-4 hover:text-ink hover:underline">
            KVKK Aydınlatma Metni
          </a>
        </p>
      </form>
    </AuthShell>
  );
}
