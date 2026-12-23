import { ArrowRight, Check } from "lucide-react";
import clsx from "clsx";
import { INCLUDED, PRICING, TRIAL_NOTE } from "@/lib/content";
import { REGISTER_URL } from "@/lib/config";
import { ButtonLink, Section, SectionHeading } from "@/components/ui";

// Fiyatlar: paket yok. Üstte kişi sayısına göre üç fiyat, altta her şubede açık olan özellikler.
// `hideHeader`: /fiyatlar kendi başlığını taşır. `suggested`: sürgüde seçili kişi aralığı.
export default function Pricing({ hideHeader = false, suggested }: { hideHeader?: boolean; suggested?: string }) {
  return (
    <Section id="fiyatlar" className={hideHeader ? "pt-0!" : undefined}>
      {hideHeader ? (
        <h2 className="sr-only">Kişi sayısına göre fiyatlar</h2>
      ) : (
        <SectionHeading
          title="Fiyatı ekibinin büyüklüğü belirler"
          lead="Şube başına, aylık. Paket seçmezsin; her özellik her şubede açık."
        />
      )}

      <ul className={clsx("grid gap-2 md:grid-cols-3 md:gap-3", !hideHeader && "mt-8 sm:mt-14")}>
        {PRICING.map((tier) => (
          <li
            key={tier.people}
            className={clsx("flex items-center justify-between gap-4 rounded-3xl bg-foam px-6 py-5 text-espresso md:block md:rounded-[1.75rem] md:p-8", suggested === tier.people && "ring-4 ring-crema")}
          >
            <h3 className="font-display text-h3">{tier.people}</h3>
            <p className="max-md:text-right md:mt-6">
              <span className="block font-display text-4xl font-bold leading-none tabular-nums md:text-5xl md:leading-[inherit] tracking-[-0.03em]">{tier.price}</span>
              <span className="mt-1 block text-sm font-medium text-muted">TL/ay, şube başına</span>
            </p>
          </li>
        ))}
      </ul>

      <div className="mt-3 grid gap-10 rounded-[1.75rem] bg-night p-6 text-milk sm:p-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] lg:gap-16">
        <div className="flex flex-col items-start">
          <h3 className="max-w-[16ch] font-display text-h3">Hepsi her şubede açık</h3>
          <p className="mt-3 max-w-[40ch] text-base text-foam-ink">{TRIAL_NOTE} Devam etmezsen kayıtların silinmez.</p>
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
