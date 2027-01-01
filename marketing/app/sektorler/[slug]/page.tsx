import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, ChevronDown } from "lucide-react";
import clsx from "clsx";
import { ButtonLink, Container, Section, SectionHeading } from "@/components/ui";
import Breadcrumb from "@/components/Breadcrumb";
import Words from "@/components/cine/Words";
import Shell from "@/components/openings/Shell";
import NextUp from "@/components/openings/NextUp";
import CtaBand from "@/components/CtaBand";
import PanelFrame from "@/components/product/PanelFrame";
import FoldOnPhone from "@/components/sectors/FoldOnPhone";
import SectorRow, { HourScale } from "@/components/sectors/SectorRow";
import SectorScene from "@/components/sectors/SectorScene";
import SectorWeek from "@/components/sectors/SectorWeek";
import { REGISTER_URL } from "@/lib/config";
import { pageMeta } from "@/lib/seo";
import { EVERY_DAY, LIST_KIND, SECTORS, dayLabel, hoursLabel, sectorBySlug, type Sector, type SectorList } from "@/lib/sectors";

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

const TONE = {
  crema: { bg: "bg-crema", dark: false },
  terra: { bg: "bg-terra", dark: true },
  night: { bg: "bg-night", dark: true },
  foam: { bg: "bg-foam-2", dark: false },
};

/** Açılıştaki listenin maddeleri; her biri bir öncekinden birkaç dakika sonra işaretlenir. */
function sceneOf({ lists, scene }: Sector) {
  const list = lists[scene.list];
  const start = Number(scene.at.slice(0, 2)) * 60 + Number(scene.at.slice(3));
  const values = [...(scene.values ?? [])];
  const shown = list.items.length > 6 ? 5 : 6;
  const items = list.items.slice(0, shown).map((item, i) => {
    const m = start + i * 3 + (i % 2);
    return {
      text: item.text,
      time: `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`,
      value: item.unit ? values.shift() : undefined,
    };
  });
  return { title: list.name, who: list.position ?? "Herkes", items, more: list.items.length - items.length };
}

const SUMMARY = "flex min-h-11 cursor-pointer list-none items-start justify-between gap-3 [&::-webkit-details-marker]:hidden";

const Chevron = () => (
  <ChevronDown aria-hidden="true" className="mt-1 size-5 shrink-0 transition-transform group-open:rotate-180 motion-reduce:transition-none" />
);

/** `wide`: satırda tek kalan liste iki sütuna yayılır. */
function ListBlock({ list, wide }: { list: SectorList; wide: boolean }) {
  const who = [list.position ?? "Herkes", list.days !== EVERY_DAY && `her ${dayLabel(list.days).toLocaleLowerCase("tr")}`, list.inLogbook && "hijyen defterine yazılır"];
  return (
    <details open className={clsx("group min-w-0 max-md:border-t max-md:border-line max-md:py-3", wide && "md:col-span-2")}>
      <summary className={clsx(SUMMARY, "pb-2 text-espresso")}>
        <span className="min-w-0">
          <span className="block font-display text-h3">{list.name}</span>
          <span className="mt-0.5 block text-base text-muted">{who.filter(Boolean).join(", ")}</span>
        </span>
        <Chevron />
      </summary>
      <div className="tick-list">
        <ul className={clsx(wide && "gap-x-12", wide && (list.items.length > 3 ? "md:columns-2" : "md:columns-3"))}>
          {list.items.map((item, i) => (
            <li key={i} className="break-inside-avoid border-t border-line">
              <label className="flex min-h-11 cursor-pointer items-start gap-3 py-2.5 text-base leading-snug text-espresso">
                <input type="checkbox" className="mt-px size-5 shrink-0 accent-espresso" />
                <span className="min-w-0">
                  {item.text}
                  {item.unit && <span className="text-muted"> ({item.unit} yazılır)</span>}
                </span>
              </label>
            </li>
          ))}
        </ul>
        <p className="tick-note border-t border-line py-2 text-base font-semibold tabular-nums text-espresso">
          <span className="tick-count" /> / {list.items.length} tamam
        </p>
      </div>
    </details>
  );
}

const TEXT_LINK = "font-semibold text-espresso underline decoration-1 underline-offset-4 hover:decoration-2";

export default async function SectorPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const sector = sectorBySlug(slug);
  if (!sector) notFound();

  const allDay = sector.opens === sector.closes;
  const daily = sector.lists.filter((l) => l.days === EVERY_DAY);
  // Her alanda aynı başlıklar: devir yapan işletmede "açılış, kapanış" yoktur.
  const parts = [
    { title: "Vardiya başında", when: allDay ? null : sector.opens, lists: daily.filter((l) => l.type === LIST_KIND.opening) },
    { title: "Gün içinde", when: null, lists: daily.filter((l) => l.type === LIST_KIND.during) },
    { title: "Vardiya sonunda", when: allDay ? null : sector.closes, lists: daily.filter((l) => l.type === LIST_KIND.closing) },
    { title: "Haftada bir", when: null, lists: sector.lists.filter((l) => l.days !== EVERY_DAY) },
  ].filter((p) => p.lists.length > 0);
  const days = [...new Set(sector.cards.map((c) => c.day))].sort((a, b) => (a ?? 99) - (b ?? 99));
  const siblings = SECTORS.filter((s) => s.group === sector.group && s.slug !== sector.slug);
  const next = SECTORS[(SECTORS.indexOf(sector) + 1) % SECTORS.length];
  const { bg, dark } = TONE[sector.tone];

  return (
    <main>
      <Shell className={clsx(bg, dark && "stage")}>
        <Container className={clsx("grid items-center gap-8 py-8 sm:gap-12 sm:py-20 short:py-7 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]", dark ? "text-milk" : "text-espresso")}>
          <div className="min-w-0">
            <Breadcrumb
              crumbs={[{ name: "Ana sayfa", path: "/" }, { name: "Sektörler", path: "/sektorler" }, { name: sector.name, path: `/sektorler/${sector.slug}` }]}
            />
            <h1 className="mt-3 break-words font-display text-[clamp(2.5rem,5.6vw,5rem)] font-extrabold leading-[0.98] tracking-[-0.04em] sm:mt-4">
              <Words text={sector.headline} />
            </h1>
            <p className="anim-enter mt-4 max-w-[52ch] text-lead font-medium sm:mt-6" style={{ animationDelay: "300ms" }}>
              {sector.lead}
            </p>
            <div className="anim-enter mt-6 flex flex-col gap-2.5 sm:mt-8 sm:flex-row sm:gap-3" style={{ animationDelay: "380ms" }}>
              <ButtonLink href={REGISTER_URL} variant={dark ? "on-dark" : "primary"} size="lg">
                Ücretsiz başla
                <ArrowRight aria-hidden="true" />
              </ButtonLink>
              <ButtonLink href="#listeler" size="lg" variant={dark ? "on-dark-secondary" : "secondary"}>
                Listeleri gör
              </ButtonLink>
            </div>
            {sector.note && <p className={clsx("mt-6 max-w-[56ch] border-l-2 pl-4 text-base", dark ? "border-crema" : "border-espresso")}>{sector.note}</p>}
          </div>
          <div className="anim-enter min-w-0" style={{ animationDelay: "250ms" }}>
            <SectorScene {...sceneOf(sector)} />
          </div>
        </Container>
      </Shell>

      <Section id="listeler">
        <SectionHeading title="Gün hangi listelerle geçer?" lead="Maddeye dokun, ekibinin telefonunda olduğu gibi işaretlensin. Burada denediğin kaydedilmez." />
        <div className="mt-8 sm:mt-12">
          {parts.map((p) => (
            <div key={p.title} className="grid gap-x-12 gap-y-3 border-t-2 border-espresso py-6 sm:py-10 lg:grid-cols-[13rem_minmax(0,1fr)]">
              <h3 className="self-start font-display text-3xl font-extrabold leading-tight tracking-tight text-espresso lg:sticky lg:top-24">
                {p.title}
                {p.when && <span className="block text-lead font-medium tabular-nums tracking-normal text-muted">{p.when}</span>}
              </h3>
              <div className="grid min-w-0 items-start gap-x-12 md:grid-cols-2 md:gap-y-10">
                {p.lists.map((l, i) => <ListBlock key={l.name} list={l} wide={i === p.lists.length - 1 && i % 2 === 0} />)}
              </div>
            </div>
          ))}
        </div>
        <FoldOnPhone target="listeler" />
        <p className="border-t-2 border-espresso pt-6 text-base text-muted">
          Bunlar başlangıç örneğidir, resmî bir form değildir. Kendi işletmene ve mevzuatına göre düzenle.
        </p>
      </Section>

      <Section className="pt-0 sm:pt-0">
        <SectionHeading
          title="Pozisyonların çizelgede hazır."
          lead={`${allDay ? "İlk haftanı kurarken işletmen 24 saat açık sayılır" : `İlk haftanı kurarken saatler ${hoursLabel(sector)} gelir`}, değiştirebilirsin.`}
        />
        <div data-play className="mt-8 rounded-3xl bg-foam p-2 pb-3 sm:mt-12 sm:p-6">
          <PanelFrame active="Çizelge" label={`Örnek çizelge: ${sector.positions.join(", ")}`}>
            <SectorWeek positions={sector.positions} opens={sector.opens} closes={sector.closes} />
          </PanelFrame>
          <p className="mt-3 text-sm text-muted max-sm:px-2">Paneldeki ekran, örnek veriyle.</p>
        </div>
      </Section>

      <Section className="pt-0 sm:pt-0">
        <div className="grid items-start gap-12 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16">
          <div className="stage rounded-[2rem] bg-night p-6 text-milk sm:p-10 lg:order-2">
            <h2 className="font-display text-h2">Yeni gelen ne öğrenir?</h2>
            <ol className="mt-6 sm:mt-8">
              {days.map((day) => (
                <li key={day} className="grid gap-x-8 border-t border-espresso-line py-4 sm:grid-cols-[6rem_minmax(0,1fr)]">
                  <span className="pt-1 font-display text-h3 tabular-nums text-crema">{day === null ? "Sonra" : `${day}. gün`}</span>
                  <div className="min-w-0">
                    {sector.cards.filter((c) => c.day === day).map((c) => (
                      <details key={c.title} className="group">
                        <summary className={clsx(SUMMARY, "py-2")}>
                          <span className="text-lg font-semibold leading-snug">
                            {c.title}
                            {c.position && <span className="block text-base font-normal text-foam-ink">{c.position}</span>}
                          </span>
                          <Chevron />
                        </summary>
                        <ol className="list-decimal space-y-1.5 pb-4 pl-5 text-base leading-snug text-foam-ink">
                          {c.steps.map((step, n) => <li key={n}>{step}</li>)}
                        </ol>
                      </details>
                    ))}
                  </div>
                </li>
              ))}
            </ol>
          </div>
          <div className="min-w-0 lg:pt-10">
            <h2 className="font-display text-h2 text-espresso">Sık verilen görevler</h2>
            <ul className="mt-6 sm:mt-8">
              {sector.tasks.map((t) => (
                <li key={t.title} className="border-t border-line-strong py-4">
                  <span className="block text-lg font-semibold leading-snug text-espresso">{t.title}</span>
                  <span className="mt-0.5 block text-base text-muted">{t.position ?? "Herkes"}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
        <p className="mt-12 max-w-[68ch] text-lead text-muted sm:mt-16">
          Listeler ve görevler <Link href="/moduller/gorev" className={TEXT_LINK}>görev ekranında</Link>,{" "}
          {sector.lists.some((l) => l.inLogbook) && <>sıcaklık kayıtları <Link href="/moduller/hijyen" className={TEXT_LINK}>hijyen defterinde</Link>, </>}
          eğitim kartları{" "}
          <Link href="/moduller/egitim-beceri" className={TEXT_LINK}>eğitim ekranında</Link>, pozisyonlar{" "}
          <Link href="/moduller/vardiya" className={TEXT_LINK}>vardiya çizelgesinde</Link> işler.
        </p>
      </Section>

      <Section className="pt-0 sm:pt-0">
        <div className="flex flex-wrap items-baseline justify-between gap-x-8 gap-y-2">
          <h2 className="font-display text-h2 text-espresso">Benzer alanlar</h2>
          <Link href="/sektorler" className={clsx(TEXT_LINK, "inline-flex min-h-11 items-center text-base")}>Tüm sektörler</Link>
        </div>
        <div className="mt-6">
          <HourScale />
          <ul className="border-b border-line-strong">
            {siblings.map((s) => <li key={s.slug}><SectorRow sector={s} /></li>)}
          </ul>
        </div>
      </Section>

      <NextUp href={`/sektorler/${next.slug}`} title={next.name} text="bir sonraki alan" />

      <CtaBand title="Listelerin bugün hazır olsun." />
    </main>
  );
}
