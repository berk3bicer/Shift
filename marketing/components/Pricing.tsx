import { ArrowRight, Check } from "lucide-react";
import { INCLUDED, TRIAL_NOTE } from "@/lib/content";
import { REGISTER_URL } from "@/lib/config";
import { ButtonLink, Section, SectionHeading } from "@/components/ui";

// Fiyat bölümü. Sitede rakam yazmaz: fiyat kişi ve şube sayısına göre konuşulur (/fiyatlar'daki form).
// Koyu panel paket olmadığını, her özelliğin herkese açık olduğunu gösterir.
// `hideHeader`: /fiyatlar kendi başlığını ve formunu taşır.
export default function Pricing({ hideHeader = false }: { hideHeader?: boolean }) {
  return (
    <Section id="fiyatlar" className={hideHeader ? "pt-6! sm:pt-6!" : undefined}>
      {!hideHeader && (
        <div className="mb-8 flex flex-col items-start gap-6 sm:mb-14 lg:flex-row lg:items-end lg:justify-between">
          <SectionHeading
            title="Fiyatı ekibinin büyüklüğü belirler"
            lead="Kaç kişi ve kaç şube olduğunu söyle, sana dönüp fiyatını verelim. Paket seçmezsin; sitede anlattığımız her özellik açık."
          />
          <ButtonLink href="/fiyatlar" size="lg">
            Fiyat iste
            <ArrowRight aria-hidden="true" />
          </ButtonLink>
        </div>
      )}

      <div className="grid gap-10 rounded-[1.75rem] bg-night p-6 text-milk sm:p-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] lg:gap-16">
        <div className="flex flex-col items-start">
          <h3 className="max-w-[16ch] font-display text-h3">Hepsi her şubede açık</h3>
          <p className="mt-3 max-w-[40ch] text-base text-foam-ink">{TRIAL_NOTE} Süre bitince devam etmezsen panel salt okunur olur; kayıtlarını görür ve indirirsin.</p>
          <ButtonLink href={REGISTER_URL} variant="on-dark" size="lg" className="mt-8 lg:mt-auto">
            Ücretsiz başla
            <ArrowRight aria-hidden="true" />
          </ButtonLink>
        </div>
        <ul className="grid gap-x-8 gap-y-2.5 sm:grid-cols-2 sm:gap-y-3.5">
          {INCLUDED.map((item) => (
            <li key={item} className="flex items-start gap-2.5 text-base">
              <Check aria-hidden="true" size={16} strokeWidth={2.5} className="mt-1.5 shrink-0 text-crema" />
              {item}
            </li>
          ))}
        </ul>
      </div>
    </Section>
  );
}
