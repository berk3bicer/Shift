"use client";

import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { ChevronsLeftRight } from "lucide-react";
import { Container, SectionHeading } from "@/components/ui";

// Sürüklenen karşılaştırma: aynı cumartesi, grup sohbeti ve panel. İçerik temsilidir.
const CHAT = [
  ["Emre", "cumartesi kim var"],
  ["Elif", "ben sanıyordum değilim"],
  ["Mert", "programı bi daha atar mısınız"],
  ["Zeynep", "poşet kalmamış"],
  ["Emre", "ben çıkıyorum saat 4 gibi"],
];
const ROWS = [
  ["08:00–16:00", "Elif Şahin", "Giriş yaptı"],
  ["12:00–20:00", "Emre Doğan", "Giriş yaptı"],
  ["16:00–23:00", "Selin Arslan", "Havuzdan aldı"],
  ["Açılış listesi", "6 maddenin 6'sı", "Tamam"],
  ["Vardiya notu", "Poşet az kaldı", "Kayıtlı"],
];

export default function BeforeAfter() {
  const [v, setV] = useState(50);
  const box = useRef<HTMLDivElement>(null);
  const hinting = useRef(true);

  // Bölüm ilk kez görününce tutamaç bir kez iki yana kayar: sürüklenebildiği anlaşılır. Dokununca durur.
  useEffect(() => {
    const el = box.current;
    if (!el || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let frame = 0;
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        io.disconnect();
        const start = performance.now() + 250;
        const tick = (now: number) => {
          if (!hinting.current) return;
          const t = Math.min(1, Math.max(0, (now - start) / 2400));
          setV(Math.round((50 + Math.sin(t * Math.PI * 2) * 30 * (1 - t * 0.35)) * 10) / 10);
          if (t < 1) frame = requestAnimationFrame(tick);
        };
        frame = requestAnimationFrame(tick);
      },
      { threshold: 0.6 },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      cancelAnimationFrame(frame);
    };
  }, []);

  const stopHint = () => {
    hinting.current = false;
  };

  // Sürükleme alanın her yerinden başlar: iOS'ta kaydırma çubuğu yalnız tutamacından tutulunca çalışıyor.
  // Fare tıkladığı yere gider; parmak sınırı olduğu yerden iter. Dikey hareket sayfayı kaydırır (touch-action).
  const grab = useRef({ x: 0, v: 50 });
  const place = (n: number) => setV(Math.min(100, Math.max(0, n)));
  const down = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const r = e.currentTarget.getBoundingClientRect();
    const from = e.pointerType === "mouse" ? ((e.clientX - r.left) / r.width) * 100 : v;
    grab.current = { x: e.clientX, v: from };
    place(from);
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const move = (e: PointerEvent<HTMLDivElement>) => {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    place(grab.current.v + ((e.clientX - grab.current.x) / e.currentTarget.offsetWidth) * 100);
  };

  return (
    <section className="py-14 sm:py-28">
      <Container>
        <SectionHeading title="Aynı cumartesi, iki hâli." lead="Tutamacı sürükle: solda grup sohbeti, sağda panel. Örnek veri." />

        <div ref={box} onPointerDownCapture={stopHint} onKeyDownCapture={stopHint} onPointerDown={down} onPointerMove={move} className="compare relative mt-8 select-none overflow-hidden rounded-[2rem] sm:mt-10" style={{ "--v": `${v}%` } as CSSProperties}>
          {/* panel (alt katman) */}
          <div className="bg-night p-4 pt-14 sm:p-10 sm:pt-16">
            <p className="absolute right-4 top-4 rounded-full bg-crema px-4 py-1.5 text-sm font-semibold text-espresso">Shiftle</p>
            <ul className="space-y-2">
              {ROWS.map(([a, b, c]) => (
                <li key={a} className="flex h-16 items-center justify-end gap-3 rounded-2xl bg-espresso-2 px-4 text-right text-milk sm:h-[4.5rem]">
                  <span className="min-w-0 leading-tight">
                    <span className="block text-base font-semibold">{b}</span>
                    <span className="block text-sm text-foam-ink">{a}</span>
                  </span>
                  <span className="shrink-0 rounded-full bg-milk px-3 py-1 text-xs font-semibold text-espresso sm:text-sm">{c}</span>
                </li>
              ))}
            </ul>
          </div>
          {/* sohbet (üst katman, sağdan kırpılır) */}
          <div className="compare-top absolute inset-0 bg-foam-2 p-4 pt-14 sm:p-10 sm:pt-16">
            <p className="absolute left-4 top-4 rounded-full bg-night px-4 py-1.5 text-sm font-semibold text-milk">Grup sohbeti</p>
            <ul className="space-y-2">
              {CHAT.map(([who, text]) => (
                <li key={text} className="flex h-16 w-[88%] flex-col justify-center rounded-2xl rounded-bl-sm bg-milk px-3 sm:px-4 text-espresso sm:h-[4.5rem] sm:w-[60%]">
                  <span className="text-xs font-semibold">{who}</span>
                  <span className="text-[0.9375rem] leading-tight sm:text-base">{text}</span>
                </li>
              ))}
            </ul>
          </div>
          <span aria-hidden="true" className="compare-line">
            <span className="compare-knob">
              <ChevronsLeftRight size={22} />
            </span>
          </span>
          <input
            type="range"
            min={0}
            max={100}
            value={Math.round(v)}
            onChange={(e) => setV(Number(e.target.value))}
            aria-label="Grup sohbeti ile panel arasındaki sınır"
            aria-valuetext={`Yüzde ${Math.round(v)} sohbet görünüyor`}
            className="compare-range"
          />
        </div>
      </Container>
    </section>
  );
}
