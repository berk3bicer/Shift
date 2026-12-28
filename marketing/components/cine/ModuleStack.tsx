import Link from "next/link";
import clsx from "clsx";
import { ArrowRight } from "lucide-react";
import { Container, SectionHeading } from "@/components/ui";
import ModuleIcon from "@/components/ModuleIcon";
import { PanelFrame, Peek, PoolScreen, ScheduleScreen, TasksScreen, TimeclockScreen } from "@/components/product";
import { MODULE_PAGES } from "@/lib/modules";
import Fit from "./Fit";

// Dört ana iş: kaydırdıkça birbirinin üstüne binen büyük renkli kartlar.
const LOOK = [
  { slug: "vardiya", card: "bg-night text-milk", sub: "text-foam-ink", active: "Çizelge", screen: <ScheduleScreen /> },
  { slug: "gorev", card: "bg-crema text-espresso", sub: "text-espresso", active: "Görevler", screen: <TasksScreen /> },
  { slug: "giris-cikis", card: "bg-foam-2 text-espresso", sub: "text-muted", active: "Puantaj", screen: <TimeclockScreen /> },
  { slug: "vardiya-havuzu", card: "bg-terra text-milk", sub: "text-milk", active: "Çizelge", screen: <PoolScreen /> },
] as const;

export default function ModuleStack() {
  return (
    <section id="moduller" className="py-16 sm:py-24">
      <Container>
        <SectionHeading title="Her iş kendi yerinde" lead="İşletmenin dört ana işi aynı panelde, aynı ekiple." />
        <ul className="mt-8 sm:mt-12">
          {LOOK.map((l, i) => {
            const m = MODULE_PAGES.find((x) => x.slug === l.slug)!;
            return (
              <li key={l.slug} className="stack-card mb-6 lg:sticky" style={{ top: `${5.5 + i * 1.25}rem` }}>
                <article className={clsx("grid gap-7 overflow-clip rounded-[2rem] p-5 pt-7 shadow-frame sm:p-10 lg:min-h-[32rem] lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:items-center", l.card)}>
                  <div>
                    <ModuleIcon name={m.icon} className="size-10" />
                    <h3 className="mt-5 font-display text-[clamp(2rem,3.6vw,3.25rem)] font-bold leading-[1.02] tracking-[-0.03em]">{m.headline}</h3>
                    <p className={clsx("mt-4 max-w-[46ch] text-base sm:text-lg", l.sub)}>{m.sub}</p>
                    <Link href={`/moduller/${m.slug}`} className="group mt-5 lg:mt-7 inline-flex h-12 items-center gap-2 rounded-full border-2 border-current px-6 font-semibold">
                      {m.name}
                      <ArrowRight size={18} aria-hidden="true" className="transition-transform group-hover:translate-x-1" />
                    </Link>
                  </div>
                  <div aria-hidden="true" className="text-espresso">
                    <div data-play className="hidden lg:block">
                      <Fit width={l.slug === "vardiya" ? 800 : 640}>
                        <PanelFrame active={l.active}>{l.screen}</PanelFrame>
                      </Fit>
                    </div>
                    <div data-play className="-mx-2 -mb-5 sm:mx-0 sm:-mb-10 lg:hidden">
                      <Peek active={l.active} className="h-80">{l.screen}</Peek>
                    </div>
                  </div>
                </article>
              </li>
            );
          })}
        </ul>
      </Container>
    </section>
  );
}
