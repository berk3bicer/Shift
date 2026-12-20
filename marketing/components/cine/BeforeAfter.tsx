"use client";

import { useState, type CSSProperties } from "react";
import { ChevronsLeftRight } from "lucide-react";
import { Container, SectionHeading } from "@/components/ui";

// Sürüklenen karşılaştırma: aynı cumartesi, grup sohbeti ve panel. İçerik temsilidir.
const CHAT = [
  ["Emre", "cumartesi kim var"],
  ["Elif", "ben sanıyordum değilim"],
  ["Mert", "programı bi daha atar mısınız"],
  ["Zeynep", "süt kalmamış"],
  ["Emre", "ben çıkıyorum saat 4 gibi"],
];
const ROWS = [
  ["08:00–16:00", "Elif Şahin", "Giriş yaptı"],
  ["10:00–18:00", "Zeynep Kaya", "Giriş yaptı"],
  ["16:00–23:00", "Mert Aydın", "Havuzdan aldı"],
  ["Açılış listesi", "6 maddenin 6'sı", "Tamam"],
  ["Vardiya notu", "Süt az kaldı", "Kayıtlı"],
];

export default function BeforeAfter() {
  const [v, setV] = useState(50);
  return (
    <section className="py-20 sm:py-28">
      <Container>
        <SectionHeading title="Aynı cumartesi, iki hâli." lead="Tutamacı sürükle: solda grup sohbeti, sağda panel. Örnek veri." />

        <div className="compare relative mt-10 overflow-hidden rounded-[2rem]" style={{ "--v": `${v}%` } as CSSProperties}>
          {/* panel (alt katman) */}
          <div className="bg-night p-4 pt-14 sm:p-10 sm:pt-16">
            <p className="absolute right-4 top-4 rounded-full bg-crema px-4 py-1.5 text-sm font-semibold text-espresso">Shiftle</p>
            <ul className="space-y-2">
              {ROWS.map(([a, b, c]) => (
                <li key={a} className="flex h-16 items-center justify-end gap-3 rounded-2xl bg-espresso-2 px-4 text-right text-milk sm:h-[4.5rem]">
                  <span className="min-w-0 leading-tight">
                    <span className="block truncate text-base font-semibold">{b}</span>
                    <span className="block truncate text-sm text-foam-ink">{a}</span>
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
                <li key={text} className="flex h-16 w-[85%] flex-col justify-center rounded-2xl rounded-bl-sm bg-milk px-4 text-espresso sm:h-[4.5rem] sm:w-[60%]">
                  <span className="text-xs font-semibold">{who}</span>
                  <span className="truncate text-base">{text}</span>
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
            value={v}
            onChange={(e) => setV(Number(e.target.value))}
            aria-label="Grup sohbeti ile panel arasındaki sınır"
            aria-valuetext={`Yüzde ${v} sohbet görünüyor`}
            className="compare-range"
          />
        </div>
      </Container>
    </section>
  );
}
