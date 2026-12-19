import type { Metadata } from "next";
import Link from "next/link";
import { MODULE_PAGES, ROADMAP_MODULES, phaseLabel } from "@/lib/modules";
import { Section, SectionHeading } from "@/components/ui";
import CtaBand from "@/components/CtaBand";

// /moduller — detay sayfası olan modüller tek çerçevede satır satır; sayfası olmayanlar
// linksiz, durumuyla. Henüz yayında olmayan modül "var" gibi sunulmaz.

export const metadata: Metadata = {
  title: "Modüller — Shiftle",
  description:
    "Vardiya, görev, giriş-çıkış, vardiya havuzu bugün; stok, tedarik ve hijyen yol haritasında. Shiftle'nin tüm modülleri tek sayfada.",
};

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
      <Section className="pb-12 sm:pb-16">
        <SectionHeading
          as="h1"
          title="Her iş için bir modül."
          lead="Önce çekirdek: vardiya, görev, giriş-çıkış ve havuz bugün hazır. Stok ve hijyen yol haritasında; hangi modülün ne zaman geleceğini açıkça söylüyoruz."
        />
      </Section>

      <Section className="pt-0 sm:pt-0">
        <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line">
          {MODULE_PAGES.map((m) => (
            <li key={m.slug}>
              <Link
                href={`/moduller/${m.slug}`}
                className="group grid items-center gap-x-8 gap-y-2 px-5 py-6 transition-colors hover:bg-foam sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:px-7"
              >
                <div>
                  <h2 className="font-display text-h3 text-espresso">{m.name}</h2>
                  <p className="mt-1 max-w-[62ch] text-base text-muted">{m.headline}</p>
                </div>
                <Status live={!m.phase} label={m.phase ? "Yakında" : "Yayında"} />
                <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-espresso group-hover:underline underline-offset-4">
                  İncele
                </span>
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

      <CtaBand />
    </main>
  );
}
