import { ArrowRight } from "lucide-react";
import { ButtonLink, Container } from "@/components/ui";
import { TRIAL_NOTE } from "@/lib/content";
import { LOGIN_URL, REGISTER_URL } from "@/lib/config";

// Kapanış: crema kart, dev başlık ve dönen mühür. Altındaki koyu footer'dan ayrışır.
// `sub`, eski çağrılarla uyum için `lead`'in takma adı.
export default function CtaBand({
  title = "Bu haftanın çizelgesini bugün kur.",
  lead,
  sub,
  planned = false,
}: {
  title?: string;
  lead?: string;
  sub?: string;
  /** Henüz açık olmayan modülün sayfası: kayıt çağrısı yerine açık modüllere götürür. */
  planned?: boolean;
}) {
  const text = lead ?? sub ?? (planned ? "Vardiya, görev, giriş-çıkış, izin ve hijyen defteri bugün çalışıyor." : "İlk şubeni ve ekibini ekle; çizelge, görevler ve giriş-çıkış hemen çalışsın.");
  return (
    <section className="px-2 pb-2 pt-10 sm:px-3 sm:pb-3">
      <div data-rise className="relative overflow-clip rounded-[1.75rem] bg-crema py-14 sm:rounded-[2.5rem] sm:py-32">
        <span aria-hidden="true" className="cta-rings" />
        <Container className="relative">
          <h2 className="max-w-[14ch] break-words font-display text-mega text-espresso">{title}</h2>
          <p className="mt-6 max-w-[52ch] text-lead font-medium text-espresso">{text}</p>
          <div className="mt-8 flex flex-col gap-3 sm:mt-10 sm:flex-row">
            <ButtonLink href={planned ? "/moduller" : REGISTER_URL} variant="primary" size="lg">
              {planned ? "Açık modülleri gör" : "Ücretsiz başla"}
              <ArrowRight aria-hidden="true" />
            </ButtonLink>
            {!planned && (
              <ButtonLink href={LOGIN_URL} variant="secondary" size="lg">
                Giriş yap
              </ButtonLink>
            )}
          </div>
          {!planned && <p className="mt-5 text-base font-medium text-espresso">{TRIAL_NOTE}</p>}
          <svg aria-hidden="true" viewBox="0 0 200 200" className="spin absolute right-8 top-1/2 hidden size-56 -translate-y-1/2 text-espresso xl:block">
            <defs>
              <path id="seal" d="M100 100m-78 0a78 78 0 1 1 156 0a78 78 0 1 1-156 0" />
            </defs>
            <text fontSize="17" fontWeight="700" fill="currentColor">
              <textPath href="#seal" textLength="485">vardiya · görev · mesai · havuz · duyuru ·</textPath>
            </text>
          </svg>
        </Container>
      </div>
    </section>
  );
}
