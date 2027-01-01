import { Container, Section, SectionHeading } from "@/components/ui";
import Words from "@/components/cine/Words";
import Shell from "@/components/openings/Shell";
import NextUp from "@/components/openings/NextUp";
import CtaBand from "@/components/CtaBand";
import SectorRow, { HourScale } from "@/components/sectors/SectorRow";
import { pageMeta } from "@/lib/seo";
import { GROUPS, LIST_KIND, SECTORS, sectorBySlug } from "@/lib/sectors";

export const metadata = pageMeta({
  title: "Sektöre göre vardiya ve kontrol listeleri | Shiftle",
  description:
    "Restorandan depoya 16 alan için hazır pozisyonlar, açılış ve kapanış listeleri, görevler ve eğitim kartları. Alanını seç, istemediğini çıkar, kendine göre değiştir.",
  path: "/sektorler",
});

// Aynı iş, üç ayrı liste: paketlerin kendi kapanış listeleri.
const CLOSINGS = ["firin-ve-pastane", "magaza", "depo-ve-lojistik"].map((slug) => {
  const sector = sectorBySlug(slug)!;
  return { sector, list: sector.lists.find((l) => l.type === LIST_KIND.closing)! };
});

const STEPS = [
  { title: "Alanını seç", text: "Kayıt formunda bir kez sorulur, kurulumda değiştirebilirsin." },
  { title: "İstemediğini çıkar", text: "Her listenin içini açıp okur, işine yaramayanın işaretini kaldırırsın." },
  { title: "Sonra değiştir", text: "Ad, madde, gün ve pozisyon senindir. İstediğin zaman düzeltir, silersin." },
];

export default function SectorsPage() {
  return (
    <main>
      <Shell className="stage bg-night">
        <Container className="py-9 text-milk sm:py-20">
          <h1 className="max-w-[14ch] break-words font-display text-mega">
            <Words text="İşletmen neyse, listesi ona göre." />
          </h1>
          <p className="anim-enter mt-5 max-w-[58ch] text-lead text-foam-ink sm:mt-6" style={{ animationDelay: "300ms" }}>
            Fırın altıda yanar, güvenlik hiç kapanmaz. Alanını seç; çalışma saati, pozisyonlar ve listeler ona göre gelir, hepsini değiştirebilirsin.
          </p>
          <div className="mt-10 sm:mt-16">
            <div className="lg:pl-44"><HourScale dark /></div>
            {GROUPS.map((group, g) => (
              <section key={group} className="pt-8 first:pt-0 lg:grid lg:grid-cols-[9.5rem_minmax(0,1fr)] lg:gap-6 lg:pt-0 lg:[&+&]:mt-6">
                <h2 className="pb-3 text-base font-semibold text-crema lg:border-t lg:border-espresso-line lg:py-4">{group}</h2>
                <ul>
                  {SECTORS.filter((s) => s.group === g).map((s) => (
                    <li key={s.slug}><SectorRow sector={s} i={SECTORS.indexOf(s)} dark /></li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </Container>
      </Shell>

      <Section>
        <SectionHeading title="Kapanış her yerde aynı değil." lead="Fırıncı yarının hamurunu hazırlar, kasiyer farkı yazar, depocu koliyi sayar. Hazır gelen üç liste:" />
        <div className="mt-8 grid divide-y divide-line-strong border-y-2 border-espresso sm:mt-12 lg:grid-cols-3 lg:divide-x lg:divide-y-0">
          {CLOSINGS.map(({ sector, list }) => (
            <div key={sector.slug} className="py-6 lg:px-8 lg:py-8 lg:first:pl-0 lg:last:pr-0">
              <h3 className="font-display text-h3 text-espresso">{list.name}</h3>
              <p className="mt-1 text-base text-muted">{sector.name}, {list.position ?? "herkes"}</p>
              <ul className="mt-5 space-y-3 text-base leading-snug text-espresso">
                {list.items.map((item) => (
                  <li key={item.text} className="flex gap-3">
                    <span aria-hidden="true" className="mt-0.5 size-5 shrink-0 rounded-md border-2 border-espresso" />
                    {item.text}
                  </li>
                ))}
              </ul>
            </div>
          ))}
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
        <p className="mt-8 max-w-[62ch] text-lead text-espresso">
          <strong className="font-semibold">Alanın listede yoksa</strong> kurulumda “Diğer”i seçersin. Genel açılış ve kapanış listesi gelir, gerisini kendi cümlelerinle eklersin.
        </p>
      </Section>

      <NextUp href="/moduller/gorev" title="Görev ve kontrol listeleri" text="listeler her gün nasıl işliyor" />

      <CtaBand title="Listelerin bugün hazır olsun." />
    </main>
  );
}
