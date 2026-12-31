import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";
import { Container, Section, SectionHeading, ButtonLink } from "@/components/ui";
import Words from "@/components/cine/Words";
import Shell from "@/components/openings/Shell";
import NextUp from "@/components/openings/NextUp";
import CtaBand from "@/components/CtaBand";
import { REGISTER_URL } from "@/lib/config";
import { pageMeta } from "@/lib/seo";
import { GROUPS, SECTORS, sectorBySlug } from "@/lib/sectors";

export const metadata = pageMeta({
  title: "Sektöre göre vardiya ve kontrol listeleri | Shiftle",
  description:
    "Restorandan depoya 16 alan için hazır pozisyonlar, açılış ve kapanış listeleri, görevler ve eğitim kartları. Alanını seç, istemediğini çıkar, kendine göre değiştir.",
  path: "/sektorler",
});

// Açılışta üç alandan birer gerçek liste, üst üste konmuş kâğıt gibi.
const SHEETS = [
  { slug: "restoran", place: "-rotate-3 lg:translate-x-2" },
  { slug: "magaza", place: "rotate-2 lg:translate-x-8" },
  { slug: "depo-ve-lojistik", place: "-rotate-1 max-sm:hidden" },
].map(({ slug, place }) => {
  const sector = sectorBySlug(slug)!;
  return { place, sector: sector.name, list: sector.lists[0] };
});

const STEPS = [
  { title: "Alanını seç", text: "Kayıt formunda bir kez sorulur, kurulumda değiştirebilirsin." },
  { title: "İstemediğini çıkar", text: "Her listenin içini açıp okur, işine yaramayanın işaretini kaldırırsın." },
  { title: "Sonra değiştir", text: "Ad, madde, gün ve pozisyon senindir. İstediğin zaman düzeltir, silersin." },
];

export default function SectorsPage() {
  return (
    <main>
      <Shell className="bg-crema-soft">
        <Container className="grid gap-10 py-9 text-espresso sm:py-16 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] lg:items-center lg:gap-16">
          <div className="min-w-0">
            <h1 className="max-w-[14ch] break-words font-display text-mega">
              <Words text="İşletmen neyse, listesi ona göre." />
            </h1>
            <p className="anim-enter mt-5 max-w-[52ch] text-lead font-medium sm:mt-6" style={{ animationDelay: "300ms" }}>
              16 alan için açılış, kapanış ve gün içi listeleri hazır. Kayıtta alanını seçersin, kurulumda hepsi önüne gelir.
            </p>
            <div className="anim-enter mt-6 sm:mt-8" style={{ animationDelay: "380ms" }}>
              <ButtonLink href={REGISTER_URL} size="lg" className="max-sm:w-full">
                Ücretsiz başla
                <ArrowRight aria-hidden="true" />
              </ButtonLink>
            </div>
          </div>
          <div aria-hidden="true" className="min-w-0 select-none space-y-3 px-1 lg:px-4">
            {SHEETS.map((s, i) => (
              <div key={s.sector} className={`anim-enter relative ${s.place}`} style={{ animationDelay: `${420 + i * 110}ms` }}>
                <div className="rounded-2xl bg-milk p-4 shadow-frame sm:p-5">
                  <p className="flex flex-wrap items-baseline justify-between gap-x-3">
                    <span className="font-display text-lg font-bold">{s.list.name}</span>
                    <span className="text-sm text-muted">{s.sector}</span>
                  </p>
                  <ul className="mt-2 space-y-1.5">
                    {s.list.items.slice(0, 3).map((item) => (
                      <li key={item.text} className="flex items-start gap-2.5 text-sm leading-snug">
                        <span className="mt-0.5 flex size-4 shrink-0 items-center justify-center rounded border border-line-strong">
                          <Check className="size-3" strokeWidth={3} />
                        </span>
                        {item.text}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            ))}
          </div>
        </Container>
      </Shell>

      <Section>
        <div className="space-y-10 sm:space-y-14">
          {GROUPS.map((group, g) => (
            <div key={group} data-rise className="grid gap-x-10 gap-y-3 lg:grid-cols-[14rem_minmax(0,1fr)]">
              <h2 className="font-display text-h3 text-espresso lg:pt-5">{group}</h2>
              <ul className="border-t border-line-strong">
                {SECTORS.filter((s) => s.group === g).map((s) => (
                  <li key={s.slug} className="border-b border-line-strong">
                    <Link href={`/sektorler/${s.slug}`} className="group grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-6 py-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)_10rem_auto]">
                      <span className="font-display text-h3 text-espresso">{s.name}</span>
                      <ArrowRight aria-hidden="true" className="row-span-3 size-5 shrink-0 text-espresso transition-transform duration-300 group-hover:translate-x-1 motion-reduce:transition-none md:order-last md:row-span-1" />
                      <span className="text-base text-muted">{s.short}</span>
                      <span className="text-sm tabular-nums text-muted">
                        {s.lists.length} liste, {s.lists.reduce((n, l) => n + l.items.length, 0)} madde
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="mt-12 max-w-[62ch] border-l-2 border-espresso pl-6 sm:mt-16">
          <h2 className="font-display text-h3 text-espresso">Alanın listede yoksa</h2>
          <p className="mt-2 text-base text-muted">
            Kurulumda “Diğer”i seçersin. Genel açılış ve kapanış listesi gelir, gerisini kendi cümlelerinle eklersin.
          </p>
        </div>
      </Section>

      <Section className="pt-0 sm:pt-0">
        <SectionHeading title="Kurulumda nasıl gelir?" />
        <ol className="mt-8 grid sm:mt-12 md:grid-cols-3 md:gap-x-10 lg:gap-x-14">
          {STEPS.map((s, i) => (
            <li key={s.title} className="border-t border-line-strong py-5 sm:py-6">
              <span className="font-display text-4xl font-extrabold text-espresso">{i + 1}</span>
              <h3 className="mt-3 font-display text-h3 text-espresso">{s.title}</h3>
              <p className="mt-2 max-w-[44ch] text-base text-muted">{s.text}</p>
            </li>
          ))}
        </ol>
      </Section>

      <NextUp href="/moduller/gorev" title="Görev ve kontrol listeleri" text="listeler her gün nasıl işliyor" />

      <CtaBand title="Listelerin bugün hazır olsun." />
    </main>
  );
}
