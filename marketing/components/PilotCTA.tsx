"use client";

import { useState } from "react";
import { CheckCircle2, Send } from "lucide-react";
import { ButtonLink, Container, buttonClass } from "@/components/ui";
import { PILOT_READY, CONTACT_EMAIL, REGISTER_URL } from "@/lib/config";

// Pilot başvuru bandı — espresso, sola hizalı (TASARIM.md v3). Fotoğraf/ışıma yok.
// Backend YOK: sahte endpoint UYDURULMAZ. Form, girilen bilgiyle önceden doldurulmuş bir
// mailto: üretir, kullanıcının e-posta istemcisine gerçekten devreder.
// PILOT_OPEN=false iken form RENDER EDİLMEZ (ölü mailto yayınlanmaz) — kod yerinde durur,
// CONTACT_EMAIL dolup PILOT_OPEN=true olunca aynen geri gelir. Bkz. lib/config.ts.

export default function PilotCTA() {
  const [sent, setSent] = useState(false);
  const [name, setName] = useState("");
  const [cafe, setCafe] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");

  function buildMailto() {
    const subject = encodeURIComponent(`Ücretsiz pilot talebi — ${cafe || "İşletme"}`);
    const body = encodeURIComponent(
      `Merhaba,\n\nShiftle ücretsiz pilotuna katılmak istiyorum.\n\n` +
        `Ad Soyad: ${name}\nİşletme: ${cafe}\nE-posta: ${email}\nTelefon: ${phone || "—"}\n`,
    );
    return `mailto:${CONTACT_EMAIL}?subject=${subject}&body=${body}`;
  }

  return (
    <section id="pilot" className="bg-espresso py-24 sm:py-32">
      <Container>
        <div className="grid gap-12 lg:grid-cols-[1.1fr_1fr] lg:gap-16">
          <div>
            <h2 className="font-display max-w-[18ch] text-h2 text-milk">Tanıdık işletmelerle ücretsiz pilot başlıyoruz.</h2>
            <p className="mt-5 max-w-[52ch] text-lead text-foam-ink">
              İlk işletmelerle birebir çalışıyoruz: kurulumdan ilk vardiyaya kadar yanındayız. Ücretsiz, taahhütsüz.
            </p>
          </div>

          <div className="border-t border-espresso-line pt-8 lg:border-l lg:border-t-0 lg:pl-12 lg:pt-0">
            {!PILOT_READY ? (
              <div className="flex h-full flex-col justify-center">
                <h3 className="font-display text-h3 text-milk">Pilot başvuruları yakında</h3>
                <p className="mt-3 text-base text-foam-ink">
                  İlk işletmelerle birebir çalışmaya hazırlanıyoruz. Şimdiden denemek istersen panelden ücretsiz hesap açabilirsin.
                </p>
                <div className="mt-6">
                  <ButtonLink href={REGISTER_URL} variant="on-dark" size="md">
                    Ücretsiz hesap aç
                  </ButtonLink>
                </div>
              </div>
            ) : sent ? (
              <div className="flex h-full flex-col justify-center">
                <CheckCircle2 size={28} className="text-crema" />
                <h3 className="font-display mt-4 text-h3 text-milk">Neredeyse tamam</h3>
                <p className="mt-2 text-base text-foam-ink">
                  Son bir adım: aşağıdaki düğmeyle önceden doldurulmuş e-postayı bize gönder. Pilot için 1 iş günü içinde dönüş yapıyoruz.
                </p>
                <div className="mt-6">
                  <ButtonLink href={buildMailto()} variant="on-dark" size="md">
                    <Send size={16} /> E-postayı gönder
                  </ButtonLink>
                </div>
                <button
                  type="button"
                  onClick={() => setSent(false)}
                  className="mt-4 self-start text-sm font-medium text-foam-ink underline-offset-4 hover:text-milk hover:underline"
                >
                  Bilgileri düzenle
                </button>
              </div>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setSent(true);
                }}
                className="space-y-4"
              >
                <Field id="pilot-name" label="Ad soyad" value={name} onChange={setName} required placeholder="Berke Biçer" />
                <Field id="pilot-cafe" label="İşletme adı" value={cafe} onChange={setCafe} required placeholder="İşletmenin adı" />
                <Field id="pilot-email" label="E-posta" value={email} onChange={setEmail} required type="email" placeholder="ad@isletme.com" />
                <Field id="pilot-phone" label="Telefon (opsiyonel)" value={phone} onChange={setPhone} type="tel" placeholder="05xx xxx xx xx" />
                <button type="submit" className={buttonClass({ variant: "on-dark", size: "lg", className: "w-full" })}>
                  Ücretsiz pilot iste
                </button>
              </form>
            )}
          </div>
        </div>
      </Container>
    </section>
  );
}

function Field({
  id,
  label,
  value,
  onChange,
  type = "text",
  required = false,
  placeholder,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
  required?: boolean;
  placeholder?: string;
}) {
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="text-sm font-medium text-foam-ink">
        {label}
      </label>
      <input
        id={id}
        type={type}
        required={required}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="h-11 w-full rounded-lg border border-espresso-line bg-espresso-2 px-3 text-base text-milk outline-none transition-colors placeholder:text-foam-ink/60 focus:border-crema"
      />
    </div>
  );
}
