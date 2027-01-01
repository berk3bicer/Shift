"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { KVKK_MISSING, KVKK_VERSION, TERMS_MISSING } from "@/lib/kvkk";
import { MIN_PASSWORD, PASSWORD_HINT, PASSWORD_SHORT } from "@/lib/password";
import { isPhone } from "@/lib/phone";
import { afterLogin } from "@/lib/device-cleanup";
import { KvkkCheck, TermsCheck } from "@/components/shell/KvkkCheck";
import { AuthShell, authLinkClass } from "@/components/shell/AuthShell";
import { Alert, Button, Field, Input, PasswordInput } from "@/components/ui";
import SectorSelect from "@/components/setup/SectorSelect";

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

  // Hata, ait olduğu alanın altında yazar: form uzun, en üstteki kutu ekran dışında kalıyor.
  const [invalid, setInvalid] = useState<{ field: string; message: string } | null>(null);

  // Backend validator ile aynı kurallar; sunucuya gitmeden önce kullanıcıyı uyar.
  function clientError(): [field: string, message: string] | null {
    if (!businessName.trim()) return ["businessName", "İşletme adı gerekli."];
    if (businessType < 0) return ["businessType", "İşletmenin alanını seç."];
    if (!fullName.trim()) return ["fullName", "Ad soyad gerekli."];
    if (!EMAIL_RE.test(email)) return ["email", "Geçerli bir e-posta gir."];
    if (!isPhone(phone)) return ["phone", "Telefon numarası geçersiz. Örnek: 0532 123 45 67"];
    if (password.length < MIN_PASSWORD) return ["password", PASSWORD_SHORT];
    if (!kvkkRead) return ["consent", KVKK_MISSING];
    if (!termsAccepted) return ["consent", TERMS_MISSING];
    return null;
  }

  const errorOf = (field: string) => (invalid?.field === field ? invalid.message : undefined);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const found = clientError();
    setInvalid(found && { field: found[0], message: found[1] });
    if (found) {
      document.getElementById(found[0])?.focus();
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
      <form noValidate onSubmit={onSubmit} className="space-y-4">
        {error && (
          <div ref={(el) => el?.scrollIntoView({ block: "nearest" })}>
            <Alert tone="danger">{error}</Alert>
          </div>
        )}

        <Field label="İşletme adı" htmlFor="businessName" error={errorOf("businessName")}>
          <Input
            id="businessName"
            aria-invalid={invalid?.field === "businessName"}
            type="text"
            required
            maxLength={150}
            controlSize="lg"
            value={businessName}
            onChange={(e) => setBusinessName(e.target.value)}
            placeholder="İşletmenin adı"
          />
        </Field>

        <Field label="İşletmenin alanı" htmlFor="businessType" error={errorOf("businessType")} hint="Pozisyonların ve listelerin buna göre hazır gelir, sonra değiştirirsin.">
          <SectorSelect
            id="businessType"
            aria-invalid={invalid?.field === "businessType"}
            controlSize="lg"
            value={businessType}
            onChange={(e) => setBusinessType(Number(e.target.value))}
          />
        </Field>

        <Field label="Ad soyad" htmlFor="fullName" error={errorOf("fullName")}>
          <Input
            id="fullName"
            aria-invalid={invalid?.field === "fullName"}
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

        <Field label="E-posta" htmlFor="email" error={errorOf("email")}>
          <Input
            id="email"
            aria-invalid={invalid?.field === "email"}
            type="email"
            required
            autoComplete="email"
            controlSize="lg"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="ad@isletme.com"
          />
        </Field>

        <Field label="Telefon" htmlFor="phone" error={errorOf("phone")} optional hint="Kurulumda yardım etmek için arayabiliriz.">
          <Input
            id="phone"
            aria-invalid={invalid?.field === "phone"}
            type="tel"
            maxLength={25}
            autoComplete="tel"
            controlSize="lg"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="0532 123 45 67"
          />
        </Field>

        <Field label="Şifre" htmlFor="password" error={errorOf("password")} hint={PASSWORD_HINT}>
          <PasswordInput
            id="password"
            aria-invalid={invalid?.field === "password"}
            required
            minLength={MIN_PASSWORD}
            autoComplete="new-password"
            controlSize="lg"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </Field>

        <div className="space-y-2.5">
          <KvkkCheck checked={kvkkRead} onChange={setKvkkRead} />
          <TermsCheck checked={termsAccepted} onChange={setTermsAccepted} />
          {errorOf("consent") && <p id="consent" role="alert" className="text-xs text-danger">{errorOf("consent")}</p>}
        </div>

        <Button type="submit" size="lg" fullWidth loading={loading}>
          Kayıt ol
        </Button>
      </form>
    </AuthShell>
  );
}
