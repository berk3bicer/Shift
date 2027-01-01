import ModulesBoard from "@/components/openings/ModulesBoard";
import Link from "next/link";
import clsx from "clsx";
import { OPERATIONS_ONLY } from "@/lib/pilot";
import { MODULE_PAGES, ROADMAP_MODULES, phaseLabel } from "@/lib/modules";
import { Section, SectionHeading } from "@/components/ui";
import NextUp from "@/components/openings/NextUp";
import CtaBand from "@/components/CtaBand";
import MiniVisual from "@/components/visuals/MiniVisual";
import { ArrowRight } from "lucide-react";
import { pageMeta } from "@/lib/seo";

// /moduller — detay sayfası olan modüller tek çerçevede satır satır; sayfası olmayanlar
// linksiz, durumuyla. Henüz yayında olmayan modül "var" gibi sunulmaz.

export const metadata = pageMeta({
  title: "Vardiya ve ekip yönetimi modülleri | Shiftle",
  description: OPERATIONS_ONLY
    ? "Vardiya, puantaj, izin, görev ve hijyen kayıtlarının nasıl çalıştığını incele. Hangi modülün bugün açık, hangisinin planda olduğunu gör."
    : "Vardiya, puantaj, ay sonu, izin, görev, belge ve hijyen kayıtlarının nasıl çalıştığını incele. Hangi modülün bugün açık, hangisinin planda olduğunu gör.",
  path: "/moduller",
});

const ALL_JOURNEY = [
  { when: "Pazar", title: "Hafta kurulur", text: "Vardiyalar takvime girer, çakışma ve saat limiti anında görünür, hafta yayınlanır.", href: "/moduller/vardiya" },
  { when: "Sabah", title: "Kapı açılır", text: "Ekip telefonundan giriş yapar, açılış listesi madde madde işaretlenir.", href: "/moduller/gorev" },
  { when: "Gün içi", title: "Plan bozulur", text: "Gelemeyen vardiyasını havuza bırakır, aynı roldeki biri alır.", href: "/moduller/vardiya-havuzu" },
  { when: "Ay sonu", title: "Hesap hazır", text: "Ekip saatini telefonundan onaylar, avans hesaptan düşer, ayı tek ekrandan kapatırsın.", href: "/moduller/ay-sonu" },
];

// Ay sonu adımı pilot modunda yoktur.
const JOURNEY = OPERATIONS_ONLY ? ALL_JOURNEY.filter((j) => j.when !== "Ay sonu") : ALL_JOURNEY;

function Status({ live, label }: { live: boolean; label: string }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 text-sm ${live ? "text-ok" : "text-muted"}`}
    >
      <span aria-hidden="true" className={`size-1.5 rounded-full ${live ? "bg-ok" : "bg-line-strong"}`} />
      {label}
    </span>
  );
}

export default function ModulesIndexPage() {
  return (
    <main>
      <ModulesBoard />

      <Section>
        <SectionHeading title="Bir vardiyanın yolculuğu" lead="Modüller ayrı ayrı durmaz; bir günün sırasıyla birbirine bağlanır." />
        <ol className="mt-8 sm:mt-12">
          {JOURNEY.map((j) => (
            <li key={j.title} data-rise className="border-t-2 border-espresso">
              <Link href={j.href} className="journey group grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-1.5 py-5 md:gap-y-2 md:py-7 md:grid-cols-[14rem_minmax(0,1fr)_auto] md:items-center md:gap-8">
                <span className="font-display text-3xl font-extrabold tracking-tight">{j.when}</span>
                <span className="max-md:col-span-2 max-md:row-start-2">
                  <span className="block font-display text-h3">{j.title}</span>
                  <span className="mt-1 block max-w-[60ch] text-base">{j.text}</span>
                </span>
                <ArrowRight aria-hidden="true" className="size-7 transition-transform md:size-9 duration-300 group-hover:translate-x-2" />
              </Link>
            </li>
          ))}
        </ol>
      </Section>

      <Section className="pt-0 sm:pt-0">
        <SectionHeading title="Her birinin içi" />
        <ul className="mt-8 grid grid-cols-2 gap-2 sm:mt-10 sm:gap-4 lg:grid-cols-3">
          {MODULE_PAGES.map((m, i) => {
            // Üç sütunda son satırda tek kalan kart satırı doldurur.
            const alone = i === MODULE_PAGES.length - 1 && i % 3 === 0;
            return (
            <li key={m.slug} data-rise className={clsx(alone && "lg:col-span-3")}>
              <Link href={`/moduller/${m.slug}`} className={clsx("card-tap group flex h-full flex-col rounded-3xl p-2 sm:p-3", alone && "lg:grid lg:grid-cols-3 lg:items-center lg:gap-4")}>
                <MiniVisual slug={m.slug} />
                <div className={clsx("flex flex-1 items-start justify-between gap-3 px-1.5 pb-2 pt-3 sm:items-end sm:px-2 sm:pt-4", alone && "lg:col-span-2 lg:pr-4")}>
                  <span>
                    <span className="block font-display text-lg font-bold leading-tight text-espresso sm:text-h3">{m.name}</span>
                    <span className="mt-1 block text-sm text-muted sm:text-base">{m.short}</span>
                    <span className={m.phase ? "mt-2 block" : "mt-2 hidden sm:block"}>
                      <Status live={!m.phase} label={m.phase ? "Planlanıyor" : "Yayında"} />
                    </span>
                  </span>
                  <ArrowRight size={18} aria-hidden="true" className="card-arrow hidden shrink-0 text-espresso sm:block" />
                </div>
              </Link>
            </li>
            );
          })}
        </ul>
      </Section>

      <Section className="pt-0 sm:pt-0">
        <SectionHeading
          title="Diğer modüller ve sıradakiler"
          lead="Bugün kullanabileceklerin ve sırayla ekleyeceklerimiz."
        />
        <ul className="mt-10 divide-y divide-line overflow-hidden rounded-xl border border-line">
          {ROADMAP_MODULES.map((m) => (
            <li key={m.name} className="grid items-center gap-x-8 gap-y-1 px-5 py-5 sm:grid-cols-[minmax(0,1fr)_auto] sm:px-7">
              <div>
                <h3 className="font-display text-lg font-bold text-espresso">{m.name}</h3>
                <p className="mt-0.5 max-w-[62ch] text-base text-muted">{m.desc}</p>
              </div>
              <Status live={m.tag === "Çekirdekte"} label={m.tag === "Çekirdekte" ? "Yayında" : phaseLabel(m.tag)} />
            </li>
          ))}
        </ul>
      </Section>

      <NextUp href="/neden-shiftle" title="Neden Shiftle?" text="bu modüller neyin yerini alıyor" />

      <CtaBand title="Çekirdek modüller bugün hazır." />
    </main>
  );
}
