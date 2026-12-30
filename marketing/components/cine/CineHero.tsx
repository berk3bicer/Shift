"use client";

import { useRef, type CSSProperties } from "react";
import { ArrowRight, Bell, ClipboardCheck, Clock, ArrowRightLeft } from "lucide-react";
import { ButtonLink, Container } from "@/components/ui";
import HeroPlanner from "@/components/HeroPlanner";
import { REGISTER_URL } from "@/lib/config";
import { TRIAL_NOTE } from "@/lib/content";
import Glow from "./Glow";
import Words from "./Words";
import { useScrollVar } from "./useScrollVar";

// Açılış sahnesi: dev başlık, yatık duran çizelge kaydırdıkça doğrulur; yanda panelin bildirimleri süzülür.
const tilt = (r: DOMRect, vh: number) => (vh - r.top) / (vh * 0.75);

const NOTES = [
  { icon: Clock, title: "Elif giriş yaptı", text: "08:00, telefondan" },
  { icon: ClipboardCheck, title: "Açılış listesi tamam", text: "6 maddenin 6'sı" },
  { icon: ArrowRightLeft, title: "Havuza vardiya düştü", text: "Cumartesi 16:00–23:00" },
  { icon: Bell, title: "Hafta yayınlandı", text: "Ekibe bildirim gitti" },
];

export default function CineHero() {
  const board = useRef<HTMLDivElement>(null);
  useScrollVar(board, tilt);

  return (
    <section id="top" className="px-2 pt-[4.5rem] sm:px-3">
      <div className="stage relative overflow-clip rounded-[1.75rem] bg-night pb-6 sm:rounded-[2.5rem] sm:pb-14">
        <Glow />
        <Container className="relative pt-9 sm:pt-24 short:pt-7">
          <div className="grid items-end gap-10 xl:grid-cols-[minmax(0,1fr)_17rem]">
            <div>
              <h1 className="max-w-[17ch] break-words font-display text-mega text-milk">
                <Words text="Ekibini WhatsApp grubundan değil, tek bir panelden yönet." accent="tek bir panelden" />
              </h1>
              <p className="anim-enter mt-5 max-w-[56ch] max-sm:[animation-delay:220ms]! text-lead text-foam-ink sm:mt-7 short:mt-4" style={{ animationDelay: "620ms" }}>
                Shiftle, vardiyayla çalışan işletmeler için Türkçe ekip yönetimi programı. Vardiya planı, görevler ve
                giriş-çıkış aynı yerde; ekibin telefonundan görür, sen tek ekrandan yönetirsin.
              </p>
              <div className="anim-enter mt-6 flex flex-col gap-1 max-sm:[animation-delay:300ms]! sm:mt-8 sm:flex-row sm:gap-3 short:mt-4" style={{ animationDelay: "720ms" }}>
                <ButtonLink href={REGISTER_URL} variant="on-dark" size="lg" className="shine">
                  Ücretsiz başla
                  <ArrowRight aria-hidden="true" />
                </ButtonLink>
                {/* Telefonda çerçevesiz: tek ana düğme kalır, panel ilk ekrana sığar. */}
                <ButtonLink href="#gun" variant="on-dark-secondary" size="lg" className="max-sm:h-11! max-sm:shadow-none!">
                  Bir iş gününü izle
                </ButtonLink>
              </div>
              <p className="anim-enter mt-1 text-sm max-sm:[animation-delay:360ms]! text-foam-ink max-sm:text-center sm:mt-4" style={{ animationDelay: "800ms" }}>
                {TRIAL_NOTE}
              </p>
            </div>

            <ul aria-hidden="true" className="hidden space-y-3 xl:block">
              {NOTES.map((n, i) => (
                <li key={n.title} className="anim-enter" style={{ animationDelay: `${900 + i * 260}ms` }}>
                  <span className="float flex items-center gap-3 rounded-2xl border border-espresso-line bg-espresso-2/80 p-3" style={{ "--i": i } as CSSProperties}>
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-crema text-espresso">
                      <n.icon size={17} />
                    </span>
                    <span className="min-w-0 leading-tight">
                      <span className="block text-sm font-semibold text-milk">{n.title}</span>
                      <span className="block text-xs text-foam-ink">{n.text}</span>
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <div ref={board} className="tilt-stage mt-8 max-sm:-mx-2.5 sm:mt-16">
            <div className="tilt-board">
              <HeroPlanner />
            </div>
          </div>
        </Container>
      </div>
    </section>
  );
}
