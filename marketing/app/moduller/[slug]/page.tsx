import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { ReactNode } from "react";
import { MODULE_PAGES, getModule, phaseLabel } from "@/lib/modules";
import { REGISTER_URL } from "@/lib/config";
import { ButtonLink, Container, Section, SectionHeading } from "@/components/ui";
import CtaBand from "@/components/CtaBand";
import {
  ComingSoonScreen,
  PanelFrame,
  PayrollScreen,
  PhoneFrame,
  PoolScreen,
  ScheduleScreen,
  StaffTodayScreen,
  TasksScreen,
  TimeclockScreen,
} from "@/components/product";

// Modül detay sayfaları — ortak şablon: başlık + eylemler, ürün görseli (foam masa),
// özellikler (tek çerçeve), nasıl çalışır (numaralı adımlar), Türkiye farkı, diğer modüller.
// İçerik lib/modules.ts'te; tüm slug'lar SSG ile statik prerender edilir.

export function generateStaticParams() {
  return MODULE_PAGES.map((m) => ({ slug: m.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const mod = getModule(slug);
  if (!mod) return {};
  return {
    title: `${mod.name} — Shiftle`,
    description: `${mod.headline} ${mod.sub}`,
  };
}

/** Modülün ürün görseli. Yayında olmayan modüllerde sahte arayüz yok: "Yakında" ekranı. */
function Visual({ visual, name }: { visual: string; name: string }) {
  let main: ReactNode;
  let phone = false;
  switch (visual) {
    case "shiftgrid":
      main = (
        <PanelFrame active="Çizelge">
          <ScheduleScreen />
        </PanelFrame>
      );
      break;
    case "kanban":
      main = (
        <PanelFrame active="Görevler">
          <TasksScreen />
        </PanelFrame>
      );
      break;
    case "timeclock":
      phone = true;
      main = (
        <div className="space-y-4 sm:space-y-6">
          <PanelFrame active="Puantaj">
            <TimeclockScreen />
          </PanelFrame>
          <PanelFrame active="Bordro">
            <PayrollScreen />
          </PanelFrame>
        </div>
      );
      break;
    case "pool":
      phone = true;
      main = (
        <PanelFrame active="Çizelge">
          <PoolScreen />
        </PanelFrame>
      );
      break;
    default:
      main = (
        <PanelFrame active="Ana Sayfa">
          <ComingSoonScreen name={name} />
        </PanelFrame>
      );
  }

  return (
    <div className="rounded-3xl bg-foam p-3 sm:p-6">
      {phone ? (
        <div className="grid items-center gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
          {main}
          <PhoneFrame>
            <StaffTodayScreen />
          </PhoneFrame>
        </div>
      ) : (
        main
      )}
    </div>
  );
}

export default async function ModuleDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const mod = getModule(slug);
  if (!mod) notFound();

  const others = MODULE_PAGES.filter((m) => m.slug !== mod.slug);

  return (
    <main>
      <Section className="pb-12 sm:pb-16">
        <SectionHeading as="h1" title={mod.headline} lead={mod.sub} />
        {mod.phase && (
          <p className="mt-5 inline-flex items-center gap-2 rounded-full bg-foam px-3 py-1 text-sm font-medium text-espresso ring-1 ring-inset ring-line">
            <span aria-hidden="true" className="size-1.5 rounded-full bg-crema" />
            Yakında
          </p>
        )}
        <div className="mt-8 flex flex-col gap-3 sm:flex-row">
          <ButtonLink href={REGISTER_URL} variant="primary" size="lg">
            Ücretsiz başla
            <ArrowRight aria-hidden="true" />
          </ButtonLink>
          <ButtonLink href="/moduller" variant="secondary" size="lg">
            Tüm modüller
          </ButtonLink>
        </div>
      </Section>

      <Section className="pt-0 sm:pt-0" bleed>
        <Container>
          <Visual visual={mod.visual} name={mod.name} />
        </Container>
      </Section>

      <Section>
        <SectionHeading title={mod.phase ? "Neler geliyor?" : "Neler var?"} />
        <ul className="mt-10 grid overflow-hidden rounded-xl border border-line sm:grid-cols-2">
          {mod.features.map((f) => (
            <li
              key={f.title}
              className="border-t border-line p-6 first:border-t-0 sm:p-8 sm:nth-2:border-t-0 sm:even:border-l"
            >
              <h3 className="font-display text-h3 text-espresso">{f.title}</h3>
              <p className="mt-2 max-w-[62ch] text-base text-muted">{f.desc}</p>
              {f.tag === "TR" && <p className="mt-3 text-sm font-medium text-espresso">Türkiye&apos;ye özel</p>}
              {(f.tag === "Faz 2" || f.tag === "Faz 3") && (
                <p className="mt-3 text-sm font-medium text-muted">{phaseLabel(f.tag)}</p>
              )}
            </li>
          ))}
        </ul>
      </Section>

      <Section className="pt-0 sm:pt-0">
        <SectionHeading title="Nasıl çalışır?" />
        <ol className="mt-10 grid border-y border-line md:grid-cols-3">
          {mod.how.map((s, i) => (
            <li
              key={s.title}
              className="border-t border-line py-8 first:border-t-0 md:border-t-0 md:px-8 md:first:pl-0 md:last:pr-0 md:[&:not(:first-child)]:border-l"
            >
              <span className="font-display text-5xl font-extrabold tracking-tight text-espresso">{i + 1}</span>
              <h3 className="mt-3 font-display text-h3 text-espresso">{s.title}</h3>
              <p className="mt-2 text-base text-muted">{s.desc}</p>
            </li>
          ))}
        </ol>
      </Section>

      {mod.tr && (
        <section className="bg-foam py-20 sm:py-28">
          <Container>
            <div className="max-w-[44rem] border-l-2 border-espresso pl-6 sm:pl-8">
              <h2 className="font-display text-h2 text-espresso">{mod.tr.title}</h2>
              <p className="mt-5 max-w-[62ch] text-lead text-muted">{mod.tr.body}</p>
            </div>
          </Container>
        </section>
      )}

      <Section>
        <SectionHeading title="Diğer modüller" />
        <ul className="mt-8 divide-y divide-line border-y border-line">
          {others.map((m) => (
            <li key={m.slug}>
              <Link
                href={`/moduller/${m.slug}`}
                className="group flex items-center justify-between gap-6 py-4 transition-colors hover:text-espresso [&_.font-display]:group-hover:underline [&_.font-display]:underline-offset-4"
              >
                <span>
                  <span className="font-display text-lg font-bold text-espresso">{m.name}</span>
                  <span className="mt-0.5 block max-w-[62ch] text-base text-muted">{m.short}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </Section>

      <CtaBand />
    </main>
  );
}
