"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { KVKK_MISSING, KVKK_VERSION, TERMS_MISSING } from "@/lib/kvkk";
import { MIN_PASSWORD, PASSWORD_SHORT } from "@/lib/password";
import { isPhone } from "@/lib/phone";
import { afterLogin } from "@/lib/device-cleanup";
import { KvkkCheck, TermsCheck } from "@/components/shell/KvkkCheck";
import { AuthShell, authLinkClass } from "@/components/shell/AuthShell";
import { Alert, Button, Field, Input, Select } from "@/components/ui";
import { BUSINESS_TYPES } from "@/lib/price-request";

// Client validation backend RegisterValidator ile aynalı: BusinessName/FullName NotEmpty,
// Email EmailAddress, Password MinimumLength(8), BusinessType tanımlı bir değer.
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function RegisterPage() {
  const router = useRouter();
  const [businessName, setBusinessName] = useState("");
  const [businessType, setBusinessType] = useState(-1);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  // İkisi de zorunlu ve ayrı; gösterilen metin sürümü sunucuda tarihiyle kaydedilir.
  const [kvkkRead, setKvkkRead] = useState(false);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Backend validator ile aynı kurallar; sunucuya gitmeden önce kullanıcıyı uyar.
  function clientError(): string | null {
    if (!businessName.trim()) return "İşletme adı gerekli.";
    if (businessType < 0) return "İşletmenin alanını seç.";
    if (!fullName.trim()) return "Ad soyad gerekli.";
    if (!EMAIL_RE.test(email)) return "Geçerli bir e-posta gir.";
    if (!isPhone(phone)) return "Telefon numarası geçersiz. Örnek: 0532 123 45 67";
    if (password.length < MIN_PASSWORD) return PASSWORD_SHORT;
    if (!kvkkRead) return KVKK_MISSING;
    if (!termsAccepted) return TERMS_MISSING;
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
        body: JSON.stringify({ businessName, businessType, fullName, email, password, phone, kvkkVersion: KVKK_VERSION, termsAccepted }),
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
            placeholder="İşletmenin adı"
          />
        </Field>

        <Field label="İşletmenin alanı" htmlFor="businessType">
          <Select
            id="businessType"
            controlSize="lg"
            value={businessType}
            onChange={(e) => setBusinessType(Number(e.target.value))}
          >
            <option value={-1} disabled>Seç</option>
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
            placeholder="Elif Şahin"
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
            placeholder="ad@isletme.com"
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
            minLength={MIN_PASSWORD}
            autoComplete="new-password"
            controlSize="lg"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="En az 8 karakter"
          />
        </Field>

        <div className="space-y-2.5">
          <KvkkCheck checked={kvkkRead} onChange={setKvkkRead} />
          <TermsCheck checked={termsAccepted} onChange={setTermsAccepted} />
        </div>

        <Button type="submit" size="lg" fullWidth loading={loading}>
          Kayıt ol
        </Button>
      </form>
    </AuthShell>
  );
}
