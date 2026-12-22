"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { MARKETING_URL } from "@/lib/config";
import { isPhone } from "@/lib/phone";
import { afterLogin } from "@/lib/device-cleanup";
import { AuthShell, authLinkClass } from "@/components/shell/AuthShell";
import { Alert, Button, Checkbox, Field, Input, Select } from "@/components/ui";

// İşletme tipleri backend BusinessType enum'una birebir (Cafe=0..FastFood=3).
// Register kafe odaklı MVP → Kafe varsayılan seçili.
const BUSINESS_TYPES = [
  { value: 0, label: "Kafe" },
  { value: 1, label: "Restoran" },
  { value: 2, label: "Fırın" },
  { value: 3, label: "Fast Food" },
];

// Client validation backend RegisterValidator ile aynalı: BusinessName/FullName NotEmpty,
// Email EmailAddress, Password MinimumLength(8), BusinessType 0..3.
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function RegisterPage() {
  const router = useRouter();
  const [businessName, setBusinessName] = useState("");
  const [businessType, setBusinessType] = useState(0);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  // KVKK açık rızası: kutu işaretlenmeden submit backend'e gitmez (client-side gate).
  // Onayın kendisi henüz DB'ye yazılmıyor — kalıcı rıza kanıtı gap #kvkk-kalici-riza-kaniti.
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Backend validator ile aynı kurallar; sunucuya gitmeden önce kullanıcıyı uyar.
  function clientError(): string | null {
    if (!businessName.trim()) return "İşletme adı gerekli.";
    if (!fullName.trim()) return "Ad soyad gerekli.";
    if (!EMAIL_RE.test(email)) return "Geçerli bir e-posta girin.";
    if (!isPhone(phone)) return "Telefon numarası geçersiz. Örnek: 0532 123 45 67";
    if (password.length < 8) return "Şifre en az 8 karakter olmalı.";
    if (!consent) return "Devam etmek için KVKK aydınlatma metnini onaylamalısınız.";
    return null;
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const ce = clientError();
    if (ce) {
      setError(ce);
      return;
    }
    setLoading(true);
    try {
      // BFF register: kayıt + otomatik login tek çağrıda; token httpOnly cookie'ye yazılır.
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ businessName, businessType, fullName, email, password, phone }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        setError(body?.title ?? "Kayıt başarısız.");
        return;
      }
      await afterLogin();
      // Oturum açıldı; henüz şube/pozisyon yok → kuruluma düş (dashboard'a DEĞİL).
      router.replace("/onboarding");
      router.refresh();
    } catch {
      setError("Sunucuya ulaşılamadı.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthShell
      title="İşletmeni kaydet"
      description="30 gün ücretsiz dene. Kart bilgisi istemiyoruz."
      footer={
        <>
          Zaten hesabın var mı?{" "}
          <Link href="/login" className={authLinkClass}>
            Giriş yap
          </Link>
        </>
      }
    >
      <form onSubmit={onSubmit} className="space-y-4">
        {error && <Alert tone="danger">{error}</Alert>}

        <Field label="İşletme adı" htmlFor="businessName">
          <Input
            id="businessName"
            type="text"
            required
            maxLength={150}
            controlSize="lg"
            value={businessName}
            onChange={(e) => setBusinessName(e.target.value)}
            placeholder="Berke Kahve"
          />
        </Field>

        <Field label="İşletme tipi" htmlFor="businessType">
          <Select
            id="businessType"
            controlSize="lg"
            value={businessType}
            onChange={(e) => setBusinessType(Number(e.target.value))}
          >
            {BUSINESS_TYPES.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </Select>
        </Field>

        <Field label="Ad soyad" htmlFor="fullName">
          <Input
            id="fullName"
            type="text"
            required
            maxLength={150}
            autoComplete="name"
            controlSize="lg"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="Berke Biçer"
          />
        </Field>

        <Field label="E-posta" htmlFor="email">
          <Input
            id="email"
            type="email"
            required
            autoComplete="email"
            controlSize="lg"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="ornek@kafe.com"
          />
        </Field>

        <Field label="Telefon" htmlFor="phone" optional hint="Kurulumda yardım etmek için arayabiliriz.">
          <Input
            id="phone"
            type="tel"
            maxLength={25}
            autoComplete="tel"
            controlSize="lg"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="0532 123 45 67"
          />
        </Field>

        <Field label="Şifre" htmlFor="password">
          <Input
            id="password"
            type="password"
            required
            minLength={8}
            autoComplete="new-password"
            controlSize="lg"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="En az 8 karakter"
          />
        </Field>

        {/* KVKK rızası — metin marketing sitesinde (/kvkk), ayrı origin olduğu için env-driven URL. */}
        <label className="flex items-start gap-2.5 text-[13px] text-muted">
          <Checkbox className="mt-0.5" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
          <span>
            <a
              href={`${MARKETING_URL}/kvkk`}
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-ink underline-offset-4 hover:underline"
            >
              KVKK Aydınlatma Metni
            </a>
            &rsquo;ni okudum, kişisel verilerimin işlenmesini kabul ediyorum.
          </span>
        </label>

        <Button type="submit" size="lg" fullWidth loading={loading}>
          Kayıt ol
        </Button>
      </form>
    </AuthShell>
  );
}
