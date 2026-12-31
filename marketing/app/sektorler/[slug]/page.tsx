import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, ChevronDown } from "lucide-react";
import { ButtonLink, Container, Section, SectionHeading } from "@/components/ui";
import Breadcrumb from "@/components/Breadcrumb";
import Words from "@/components/cine/Words";
import Shell from "@/components/openings/Shell";
import NextUp from "@/components/openings/NextUp";
import CtaBand from "@/components/CtaBand";
import FoldOnPhone from "@/components/sectors/FoldOnPhone";
import { REGISTER_URL } from "@/lib/config";
import { getModule } from "@/lib/modules";
import { pageMeta } from "@/lib/seo";
import { EVERY_DAY, LIST_KIND, SECTORS, dayLabel, hoursLabel, sectorBySlug, type SectorList } from "@/lib/sectors";

export const dynamicParams = false;

export function generateStaticParams() {
  return SECTORS.map((s) => ({ slug: s.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const sector = sectorBySlug(slug);
  if (!sector) return { alternates: { canonical: null }, openGraph: null, twitter: null };
  return pageMeta({ ...sector.seo, path: `/sektorler/${sector.slug}` });
}

// Her alanda aynı üç başlık: devir yapan işletmede "açılış, kapanış" yoktur.
const PARTS = [
  { kind: LIST_KIND.opening, title: "Vardiya başında" },
  { kind: LIST_KIND.during, title: "Gün içinde" },
  { kind: LIST_KIND.closing, title: "Vardiya sonunda" },
];

const MODULES = ["gorev", "egitim-beceri", "hijyen", "vardiya"];

const Chevron = () => (
  <ChevronDown aria-hidden="true" className="mt-1 size-5 shrink-0 text-muted transition-transform group-open:rotate-180 motion-reduce:transition-none" />
);

const SUMMARY = "flex min-h-11 cursor-pointer list-none items-start justify-between gap-3 py-2 [&::-webkit-details-marker]:hidden";

function ListBlock({ list }: { list: SectorList }) {
  return (
    <details open className="group border-t border-line py-2">
      <summary className={SUMMARY}>
        <span className="min-w-0">
          <span className="block text-lg font-semibold leading-snug text-espresso">{list.name}</span>
          <span className="block text-sm text-muted">
            {list.position ?? "Herkes"}
            {list.days !== EVERY_DAY && `, her ${dayLabel(list.days).toLocaleLowerCase("tr")}`}
          </span>
          {list.inLogbook && <span className="block text-sm text-muted">Hijyen defterine yazılır</span>}
        </span>
        <Chevron />
      </summary>
      <ul className="list-disc space-y-1 pb-3 pl-5 text-[0.9375rem] leading-snug text-espresso marker:text-muted">
        {list.items.map((item, i) => (
          <li key={i}>
            {item.text}
            {item.unit && <span className="text-muted"> ({item.unit} yazılır)</span>}
          </li>
        ))}
      </ul>
    </details>
  );
}

export default async function SectorPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const sector = sectorBySlug(slug);
  if (!sector) notFound();

  const daily = sector.lists.filter((l) => l.days === EVERY_DAY);
  const weekly = sector.lists.filter((l) => l.days !== EVERY_DAY);
  const parts = PARTS.map((p) => ({ ...p, lists: daily.filter((l) => l.type === p.kind) })).filter((p) => p.lists.length > 0);
  const items = sector.lists.reduce((n, l) => n + l.items.length, 0);
  const siblings = SECTORS.filter((s) => s.group === sector.group && s.slug !== sector.slug);
  const next = SECTORS[(SECTORS.indexOf(sector) + 1) % SECTORS.length];

  return (
    <main>
      <Shell className="bg-foam-2">
        <Container className="py-8 text-espresso sm:py-16">
          <Breadcrumb
            crumbs={[{ name: "Ana sayfa", path: "/" }, { name: "Sektörler", path: "/sektorler" }, { name: sector.name, path: `/sektorler/${sector.slug}` }]}
          />
          <h1 className="mt-3 max-w-[18ch] break-words font-display text-[clamp(2.5rem,5.6vw,5rem)] font-extrabold leading-[0.98] tracking-[-0.04em] sm:mt-4">
            <Words text={sector.headline} />
          </h1>
          <p className="anim-enter mt-4 max-w-[56ch] text-lead font-medium sm:mt-6" style={{ animationDelay: "300ms" }}>
            {sector.lead}
          </p>
          <div className="anim-enter mt-6 flex flex-col gap-2.5 sm:mt-8 sm:flex-row sm:gap-3" style={{ animationDelay: "380ms" }}>
            <ButtonLink href={REGISTER_URL} size="lg">
              Ücretsiz başla
              <ArrowRight aria-hidden="true" />
            </ButtonLink>
            <ButtonLink href="#listeler" size="lg" variant="secondary">
              Listeleri gör
            </ButtonLink>
          </div>
          <p className="mt-6 text-base text-muted">
            Kurulumda {sector.lists.length} liste, {items} madde, {sector.tasks.length} sık verilen görev ve {sector.cards.length} eğitim kartı gelir.
          </p>
          {sector.note && <p className="mt-4 max-w-[62ch] rounded-2xl bg-milk p-4 text-base">{sector.note}</p>}
        </Container>
      </Shell>

      <Section id="listeler">
        <SectionHeading title="Gün hangi listelerle geçer?" />
        <div className={`mt-6 grid divide-y divide-line-strong overflow-clip rounded-[1.75rem] border border-line-strong sm:mt-10 lg:divide-x lg:divide-y-0 ${parts.length === 3 ? "lg:grid-cols-3" : "lg:grid-cols-2"}`}>
          {parts.map((p) => (
            <div key={p.title} className="min-w-0 p-5 sm:p-6">
              <h3 className="mb-3 font-display text-h3 text-espresso">{p.title}</h3>
              {p.lists.map((l) => <ListBlock key={l.name} list={l} />)}
            </div>
          ))}
        </div>
        {weekly.length > 0 && (
          <div className="mt-4 rounded-[1.75rem] bg-foam p-5 sm:p-6">
            <h3 className="mb-3 font-display text-h3 text-espresso">Haftada bir</h3>
            <div className="grid gap-x-10 md:grid-cols-2">
              {weekly.map((l) => <ListBlock key={l.name} list={l} />)}
            </div>
          </div>
        )}
        <FoldOnPhone target="listeler" />
        <p className="mt-6 max-w-[62ch] text-base text-muted">
          Bunlar başlangıç örneğidir, resmî bir form değildir. Kendi işletmene ve mevzuatına göre düzenle.
        </p>
      </Section>

      <Section className="pt-0 sm:pt-0">
        <div className="grid gap-12 lg:grid-cols-2 lg:gap-16">
          <div className="min-w-0">
            <h2 className="font-display text-h2 text-espresso">Sık verilen görevler</h2>
            <ul className="mt-6 divide-y divide-line-strong border-y border-line-strong">
              {sector.tasks.map((t) => (
                <li key={t.title} className="py-3">
                  <span className="block text-base font-semibold text-espresso">{t.title}</span>
                  <span className="block text-sm text-muted">{t.position ?? "Herkes"}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="min-w-0">
            <h2 className="font-display text-h2 text-espresso">Yeni gelen ne öğrenir?</h2>
            <div className="mt-6 divide-y divide-line-strong border-y border-line-strong">
              {sector.cards.map((c) => (
                <details key={c.title} className="group py-1">
                  <summary className={SUMMARY}>
                    <span className="min-w-0">
                      <span className="block text-base font-semibold text-espresso">{c.title}</span>
                      <span className="block text-sm text-muted">
                        {c.position ?? "Herkes"}{c.day !== null && `, ${c.day}. gün`}
                      </span>
                    </span>
                    <Chevron />
                  </summary>
                  <ol className="list-decimal space-y-1 pb-3 pl-5 text-[0.9375rem] leading-snug text-espresso marker:text-muted">
                    {c.steps.map((s, i) => <li key={i}>{s}</li>)}
                  </ol>
                </details>
              ))}
            </div>
          </div>
        </div>
        <div className="mt-10 border-l-2 border-espresso pl-5">
          <p className="text-base font-semibold text-espresso">Kurulumda gelen pozisyonlar</p>
          <p className="mt-1 text-base text-muted">{sector.positions.join(", ")}</p>
          <p className="mt-1 text-sm text-muted">
            {sector.opens === sector.closes ? "İlk haftanı kurarken işletmen 24 saat açık sayılır" : `İlk haftanı kurarken saatler ${hoursLabel(sector)} gelir`}, değiştirebilirsin.
          </p>
        </div>
      </Section>

      <Section className="pt-0 sm:pt-0">
        <div className="grid gap-10 lg:grid-cols-2 lg:gap-16">
          {siblings.length > 0 && (
            <Links title="Benzer alanlar" links={siblings.map((s) => ({ href: `/sektorler/${s.slug}`, label: s.name }))} />
          )}
          <Links title="Listeler nerede işler?" links={MODULES.map((m) => ({ href: `/moduller/${m}`, label: getModule(m)!.name }))} />
        </div>
        <Link href="/sektorler" className="mt-6 inline-flex min-h-11 items-center text-base font-semibold text-espresso underline underline-offset-4">
          Tüm sektörler
        </Link>
      </Section>

      <NextUp href={`/sektorler/${next.slug}`} title={next.name} text="bir sonraki alan" />

      <CtaBand title="Listelerin bugün hazır olsun." />
    </main>
  );
}

function Links({ title, links }: { title: string; links: { href: string; label: string }[] }) {
  return (
    <div className="min-w-0">
      <h2 className="font-display text-h3 text-espresso">{title}</h2>
      <ul className="mt-4 divide-y divide-line-strong border-y border-line-strong">
        {links.map((l) => (
          <li key={l.href}>
            <Link href={l.href} className="group flex min-h-12 items-center justify-between gap-4 py-2 text-base font-semibold text-espresso">
              {l.label}
              <ArrowRight aria-hidden="true" className="size-4 shrink-0 transition-transform duration-300 group-hover:translate-x-1 motion-reduce:transition-none" />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
