import Link from "next/link";
import clsx from "clsx";
import { ArrowRight } from "lucide-react";
import { Container, SectionHeading } from "@/components/ui";
import ModuleIcon from "@/components/ModuleIcon";
import { PanelFrame, PayrollScreen, PoolScreen, ScheduleScreen, TasksScreen } from "@/components/product";
import { MODULE_PAGES } from "@/lib/modules";
import Fit from "./Fit";

// Yayındaki dört modül: kaydırdıkça birbirinin üstüne binen büyük renkli kartlar.
const LOOK = [
  { slug: "vardiya", card: "bg-night text-milk", sub: "text-foam-ink", active: "Çizelge", screen: <ScheduleScreen /> },
  { slug: "gorev", card: "bg-crema text-espresso", sub: "text-espresso", active: "Görevler", screen: <TasksScreen /> },
  { slug: "giris-cikis", card: "bg-foam-2 text-espresso", sub: "text-muted", active: "Bordro", screen: <PayrollScreen /> },
  { slug: "vardiya-havuzu", card: "bg-terra text-milk", sub: "text-milk", active: "Çizelge", screen: <PoolScreen /> },
] as const;

export default function ModuleStack() {
  return (
    <section id="moduller" className="py-16 sm:py-24">
      <Container>
        <SectionHeading title="Her iş kendi yerinde" lead="Dört modül bugün çalışıyor. Her biri aynı panelde, aynı ekiple." />
        <ul className="mt-12">
          {LOOK.map((l, i) => {
            const m = MODULE_PAGES.find((x) => x.slug === l.slug)!;
            return (
              <li key={l.slug} className="stack-card mb-6 lg:sticky" style={{ top: `${5.5 + i * 1.25}rem` }}>
                <article className={clsx("grid gap-8 overflow-clip rounded-[2rem] p-5 shadow-frame sm:p-10 lg:min-h-[32rem] lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:items-center", l.card)}>
                  <div>
                    <ModuleIcon name={m.icon} className="size-10" />
                    <h3 className="mt-5 font-display text-[clamp(2rem,3.6vw,3.25rem)] font-bold leading-[1.02] tracking-[-0.03em]">{m.headline}</h3>
                    <p className={clsx("mt-4 max-w-[46ch] text-base sm:text-lg", l.sub)}>{m.sub}</p>
                    <Link href={`/moduller/${m.slug}`} className="group mt-7 inline-flex h-12 items-center gap-2 rounded-full border-2 border-current px-6 font-semibold">
                      {m.name}
                      <ArrowRight size={18} aria-hidden="true" className="transition-transform group-hover:translate-x-1" />
                    </Link>
                  </div>
                  <div aria-hidden="true" className="max-h-72 overflow-clip text-espresso lg:max-h-none">
                    <div className="hidden lg:block">
                      <Fit>
                        <PanelFrame active={l.active}>{l.screen}</PanelFrame>
                      </Fit>
                    </div>
                    <div className="lg:hidden">
                      <PanelFrame active={l.active}>{l.screen}</PanelFrame>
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
