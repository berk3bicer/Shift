"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import clsx from "clsx";
import { Container, SectionHeading } from "@/components/ui";
import {
  ChecklistScreen,
  NotesScreen,
  PanelFrame,
  PayrollScreen,
  PoolScreen,
  PulseScreen,
  TasksScreen,
  TimeclockScreen,
  type NavLabel,
} from "@/components/product";
import Fit from "./Fit";

// "Bir kafe günü": sahne sabit kalır, kaydırdıkça saat ilerler, zemin ışığı ve panel değişir.
// Dar ekranda ve reduced-motion'da aynı adımlar alt alta düz akar.
type Step = { time: string; title: string; text: string; active: NavLabel; screen: ReactNode; sky: string };

const STEPS: Step[] = [
  { time: "07:30", title: "Açılış listesi tamam", text: "Espresso makinesi, vitrin, kasa: her madde işaretlendi, yönetici sabah gelmeden görür.", active: "Kontrol Listeleri", screen: <ChecklistScreen />, sky: "#4a2a17" },
  { time: "08:00", title: "Elif giriş yaptı", text: "Telefonundan giriş yaptı, zaman damgasıyla kaydedildi. Puantajı elle yazan yok.", active: "Puantaj", screen: <TimeclockScreen />, sky: "#6b4213" },
  { time: "11:00", title: "Görev tamamlandı", text: "Kanıt fotoğrafı yüklendi; kim, ne zaman yaptı kayıtlı.", active: "Görevler", screen: <TasksScreen />, sky: "#5c3a1e" },
  { time: "15:30", title: "Vardiya devri notu", text: "Akşam ekibi, sabah ekibinin bıraktığı notla başlıyor.", active: "Vardiya Defteri", screen: <NotesScreen />, sky: "#4f2416" },
  { time: "16:00", title: "Vardiya havuzu", text: "Mert cumartesi vardiyasını bıraktı, Selin aldı. Grupta “kim bakar?” yazışması yok.", active: "Çizelge", screen: <PoolScreen />, sky: "#3a1f2b" },
  { time: "23:15", title: "Vardiyan nasıl geçti?", text: "Çıkıştan sonra telefonda tek soru. Zor geçen günün yanında planı görür, emeği geçene teşekkür edersin.", active: "Nabız ve Takdir", screen: <PulseScreen />, sky: "#2a1d33" },
  { time: "Ay sonu", title: "Bordro hazır", text: "Fazla mesai, gece çalışması ve toplamlar otomatik hesaplandı; hesap makinesi yok.", active: "Bordro", screen: <PayrollScreen />, sky: "#1f1a2e" },
];

export default function DayStory() {
  const track = useRef<HTMLDivElement>(null);
  const [i, setI] = useState(0);

  useEffect(() => {
    const el = track.current;
    if (!el) return;
    let frame = 0;
    const read = () => {
      frame = 0;
      const r = el.getBoundingClientRect();
      const p = Math.min(0.999, Math.max(0, -r.top / Math.max(1, r.height - window.innerHeight)));
      el.style.setProperty("--p", p.toFixed(3));
      setI(Math.floor(p * STEPS.length));
    };
    const queue = () => {
      if (!frame) frame = requestAnimationFrame(read);
    };
    read();
    window.addEventListener("scroll", queue, { passive: true });
    window.addEventListener("resize", queue);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", queue);
      window.removeEventListener("resize", queue);
    };
  }, []);

  function jump(k: number) {
    const el = track.current;
    if (!el) return;
    const top = el.getBoundingClientRect().top + window.scrollY;
    window.scrollTo({ top: top + ((k + 0.5) / STEPS.length) * (el.offsetHeight - window.innerHeight), behavior: "smooth" });
  }

  return (
    <section id="gun" aria-labelledby="gun-baslik" className="scroll-mt-16">
      <Container className="pb-10 pt-16 sm:pt-24">
        <div id="gun-baslik">
          <SectionHeading title="Bir kafe günü, baştan sona" lead="Kaydır, saat ilerlesin: Shiftle'ın günün neresinde devreye girdiğini izle." />
        </div>
      </Container>

      {/* Geniş ekran: sabit sahne */}
      <div ref={track} className="hidden h-[600vh] motion-safe:lg:block">
        <div className="sticky top-16 h-[calc(100svh-4rem)] px-3 py-3">
          <div className="stage relative flex h-full flex-col overflow-clip rounded-[2.5rem] bg-night">
            {STEPS.map((s, k) => (
              <span
                key={s.time}
                aria-hidden="true"
                className={clsx("absolute inset-0 transition-opacity duration-700", k === i ? "opacity-100" : "opacity-0")}
                style={{ background: `radial-gradient(120% 90% at 75% 15%, ${s.sky}, transparent 70%)` }}
              />
            ))}
            <Container className="relative grid min-h-0 flex-1 grid-cols-[minmax(0,0.7fr)_minmax(0,1.3fr)] items-center gap-12">
              <div className="grid">
                {STEPS.map((s, k) => (
                  <div key={s.time} className={clsx("story-copy [grid-area:1/1]", k === i ? "is-on" : k < i ? "is-past" : "")}>
                    <p className="whitespace-nowrap font-display text-[clamp(4rem,8vw,7.5rem)] font-bold leading-none tracking-[-0.05em] text-crema tabular-nums">
                      {s.time}
                    </p>
                    <h3 className="mt-6 font-display text-h2 text-milk">{s.title}</h3>
                    <p className="mt-4 max-w-[40ch] text-lead text-foam-ink">{s.text}</p>
                  </div>
                ))}
              </div>
              <div className="grid items-center [perspective:1600px]">
                {STEPS.map((s, k) => (
                  <div key={s.time} aria-hidden="true" className={clsx("story-screen [grid-area:1/1]", k === i ? "is-on" : k < i ? "is-past" : "")}>
                    <Fit width={780}>
                      <PanelFrame active={s.active}>{s.screen}</PanelFrame>
                    </Fit>
                  </div>
                ))}
              </div>
            </Container>
            <Container className="relative pb-5">
              <div className="h-0.5 overflow-hidden rounded-full bg-espresso-line" aria-hidden="true">
                <span className="story-bar block h-full origin-left bg-crema" />
              </div>
              <ol className="mt-2 grid grid-cols-7">
                {STEPS.map((s, k) => (
                  <li key={s.time}>
                    <button
                      type="button"
                      onClick={() => jump(k)}
                      aria-current={k === i ? "step" : undefined}
                      className={clsx("h-11 w-full text-left text-sm font-semibold tabular-nums transition-colors", k === i ? "text-milk" : "text-foam-ink/60 hover:text-milk")}
                    >
                      {s.time}
                      <span className="sr-only">: {s.title}</span>
                    </button>
                  </li>
                ))}
              </ol>
            </Container>
          </div>
        </div>
      </div>

      {/* Dar ekran ve reduced-motion: düz akış */}
      <Container className="pb-16 motion-safe:lg:hidden">
        <ol className="space-y-12">
          {STEPS.map((s) => (
            <li key={s.time} data-rise>
              <p className="font-display text-5xl font-bold tracking-[-0.04em] text-espresso tabular-nums">{s.time}</p>
              <h3 className="mt-2 font-display text-h3 text-espresso">{s.title}</h3>
              <p className="mt-1.5 max-w-[52ch] text-base text-muted">{s.text}</p>
              <div aria-hidden="true" className="mt-4 max-h-[22rem] overflow-clip rounded-2xl p-2 sm:p-4" style={{ background: s.sky }}>
                <PanelFrame active={s.active}>{s.screen}</PanelFrame>
              </div>
            </li>
          ))}
        </ol>
      </Container>
    </section>
  );
}
