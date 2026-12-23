"use client";

import { useRef, type CSSProperties } from "react";
import { Container } from "@/components/ui";
import { useScrollVar } from "./useScrollVar";

// Kaydırdıkça kelime kelime yanan anlatı. JS yoksa / hareket kapalıysa tamamı okunur (--p varsayılanı 1).
const TEXT =
  "Bir kafeyi kahve taşır ama ekip ayakta tutar. Kim açacak, kim kapatacak, süt kaldı mı, bu ay kaç saat çalışıldı. Cevaplar beş ayrı yerde durunca yorulan sen olursun. Shiftle hepsini tek yere koyar.";
const WORDS = TEXT.split(" ");
const progress = (r: DOMRect, vh: number) => (vh * 0.8 - r.top) / (r.height + vh * 0.25);

export default function Manifesto() {
  const ref = useRef<HTMLParagraphElement>(null);
  useScrollVar(ref, progress);
  return (
    <section className="py-16 sm:py-40">
      <Container>
        <p ref={ref} className="manifesto font-display text-[clamp(2rem,5vw,4.25rem)] font-bold leading-[1.12] tracking-[-0.03em] text-espresso" style={{ "--n": WORDS.length } as CSSProperties}>
          {WORDS.map((w, i) => (
            <span key={i} style={{ "--i": i } as CSSProperties}>
              {w}{" "}
            </span>
          ))}
        </p>
      </Container>
    </section>
  );
}
