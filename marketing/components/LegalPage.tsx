import type { ReactNode } from "react";
import { Info } from "lucide-react";
import { Container } from "@/components/ui";
import { LEGAL, LEGAL_DATE, LEGAL_READY } from "@/lib/legal";

export type LegalSection = { id: string; title: string; body: ReactNode };

/** Dolmamış bilgi köşeli parantezle görünür; sessizce boş kalmaz. */
export function Fill({ of, label }: { of: keyof typeof LEGAL; label: string }) {
  return <strong>{LEGAL[of] || `[${label}]`}</strong>;
}

// KVKK metni ve kullanım koşullarının ortak düzeni: başlık, içindekiler, bölümler.
export default function LegalPage({ title, lead, sections }: { title: string; lead: string; sections: LegalSection[] }) {
  return (
    <Container className="pb-24 pt-20 sm:pb-32 sm:pt-28">
      <header className="max-w-[44rem]">
        <h1 className="font-display text-h2 text-espresso sm:text-[clamp(2.25rem,4.4vw,3.5rem)]">{title}</h1>
        <p className="mt-5 max-w-[62ch] text-lead text-muted">{lead}</p>
        <p className="mt-3 text-base text-muted">Yürürlük: {LEGAL_DATE}</p>
      </header>

      {!LEGAL_READY && (
        <div className="mt-10 flex max-w-[68ch] items-start gap-3 border-l-2 border-crema bg-foam py-4 pl-5 pr-5">
          <Info size={18} aria-hidden="true" className="mt-1 shrink-0 text-espresso" />
          <p className="text-base text-espresso">
            <strong className="font-semibold">Taslak:</strong> köşeli parantezli bilgiler henüz doldurulmadı.
          </p>
        </div>
      )}

      <div className="lg:grid lg:grid-cols-[minmax(0,68ch)_minmax(0,1fr)] lg:gap-12">
        <nav aria-label="İçindekiler" className="mt-12 lg:sticky lg:top-24 lg:order-2 lg:mt-16 lg:self-start">
          <h2 className="font-display text-h3 text-espresso">İçindekiler</h2>
          <ol className="mt-4 text-base sm:space-y-1.5">
            {sections.map((s) => (
              <li key={s.id}>
                <a href={`#${s.id}`} className="inline-flex min-h-11 items-center text-muted underline decoration-line-strong underline-offset-4 hover:text-espresso sm:pointer-fine:min-h-0">
                  {s.title}
                </a>
              </li>
            ))}
          </ol>
        </nav>

        <div className="mt-16 max-w-[68ch] space-y-14 lg:order-1">
          {sections.map((s) => (
            <section key={s.id} id={s.id} className="scroll-mt-24">
              <h2 className="font-display text-h3 text-espresso">{s.title}</h2>
              <div className="mt-4 space-y-4 text-[1.0625rem] leading-[1.75] text-espresso/90 [&_a]:underline [&_a]:decoration-line-strong [&_a]:underline-offset-4 [&_h3]:pt-3 [&_h3]:font-semibold [&_h3]:text-espresso [&_li]:mt-2 [&_strong]:font-semibold [&_strong]:text-espresso [&_ul]:list-disc [&_ul]:pl-5">
                {s.body}
              </div>
            </section>
          ))}
        </div>
      </div>
    </Container>
  );
}
