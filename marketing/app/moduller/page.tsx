import ModulesBoard from "@/components/openings/ModulesBoard";
import type { Metadata } from "next";
import Link from "next/link";
import { MODULE_PAGES, ROADMAP_MODULES, phaseLabel } from "@/lib/modules";
import { Section, SectionHeading } from "@/components/ui";
import NextUp from "@/components/openings/NextUp";
import CtaBand from "@/components/CtaBand";
import MiniVisual from "@/components/visuals/MiniVisual";
import { ArrowRight } from "lucide-react";

// /moduller — detay sayfası olan modüller tek çerçevede satır satır; sayfası olmayanlar
// linksiz, durumuyla. Henüz yayında olmayan modül "var" gibi sunulmaz.

export const metadata: Metadata = {
  title: "Modüller — Shiftle",
  description:
    "Vardiya, görev, giriş-çıkış, vardiya havuzu bugün; stok, tedarik ve hijyen yol haritasında. Shiftle'nin tüm modülleri tek sayfada.",
};

const JOURNEY = [
  { when: "Pazar", title: "Hafta kurulur", text: "Vardiyalar takvime girer, çakışma ve saat limiti anında görünür, hafta yayınlanır.", href: "/moduller/vardiya" },
  { when: "Sabah", title: "Kapı açılır", text: "Ekip telefonundan giriş yapar, açılış listesi madde madde işaretlenir.", href: "/moduller/gorev" },
  { when: "Gün içi", title: "Plan bozulur", text: "Gelemeyen vardiyasını havuza bırakır, aynı roldeki biri alır.", href: "/moduller/vardiya-havuzu" },
  { when: "Ay sonu", title: "Hesap hazır", text: "Giriş-çıkış kayıtları mesaiye dönüşür, onaylayıp CSV olarak indirirsin.", href: "/moduller/giris-cikis" },
];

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
        <ol className="mt-12">
          {JOURNEY.map((j) => (
            <li key={j.title} data-rise className="border-t-2 border-espresso">
              <Link href={j.href} className="journey group grid gap-2 py-7 md:grid-cols-[14rem_minmax(0,1fr)_auto] md:items-center md:gap-8">
                <span className="font-display text-3xl font-extrabold tracking-tight">{j.when}</span>
                <span>
                  <span className="block font-display text-h3">{j.title}</span>
                  <span className="mt-1 block max-w-[60ch] text-base">{j.text}</span>
                </span>
                <ArrowRight aria-hidden="true" className="size-9 transition-transform duration-300 group-hover:translate-x-2" />
              </Link>
            </li>
          ))}
        </ol>
      </Section>

      <Section className="pt-0 sm:pt-0">
        <SectionHeading title="Her birinin içi" />
        <ul className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {MODULE_PAGES.map((m) => (
            <li key={m.slug} data-rise>
              <Link href={`/moduller/${m.slug}`} className="card-tap group flex h-full flex-col rounded-3xl p-3">
                <MiniVisual slug={m.slug} />
                <div className="flex flex-1 items-end justify-between gap-3 px-2 pb-2 pt-4">
                  <span>
                    <span className="block font-display text-h3 text-espresso">{m.name}</span>
                    <span className="mt-1 block text-base text-muted">{m.short}</span>
                    <span className="mt-2 block">
                      <Status live={!m.phase} label={m.phase ? "Yakında" : "Yayında"} />
                    </span>
                  </span>
                  <ArrowRight size={18} aria-hidden="true" className="card-arrow shrink-0 text-espresso" />
                </div>
              </Link>
            </li>
          ))}
        </ul>
      </Section>

      <Section className="pt-0 sm:pt-0">
        <SectionHeading
          title="Yol haritasındakiler"
          lead="Hepsini aynı anda değil, sırayla inşa ediyoruz; derinlik genişlikten önce gelir."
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

      <NextUp href="/neden-shift" title="Neden Shiftle?" text="bu modüller neyin yerini alıyor" />

      <CtaBand title="Çekirdek modüller bugün hazır." />
    </main>
  );
}
