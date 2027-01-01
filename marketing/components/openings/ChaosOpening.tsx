"use client";

import { useState, type CSSProperties } from "react";
import clsx from "clsx";
import { ButtonLink, Container } from "@/components/ui";
import { REGISTER_URL } from "@/lib/config";
import Words from "@/components/cine/Words";
import Shell from "./Shell";

// /neden-shiftle açılışı: dağınık mesajlar tek tuşla panele dönüşür. Mesajlar temsilidir.
type Msg = { who: string; text: string; tidy: string; where: string; x: number; y: number; r: number };
const MSGS: Msg[] = [
  { who: "Emre", text: "yarın kim açıyor??", tidy: "Yarın 07:00, Elif açıyor", where: "Çizelge", x: 2, y: 2, r: -6 },
  { who: "Elif", text: "cumartesi gelemiyorum", tidy: "Cumartesi vardiyası havuzda", where: "Havuz", x: 46, y: 14, r: 4 },
  { who: "Sen", text: "liste yapıldı mı", tidy: "Açılış listesi: 6/6", where: "Görevler", x: 10, y: 34, r: 3 },
  { who: "Zeynep", text: "dün kaçta çıktım ben", tidy: "Çıkış kaydı: 16:04", where: "Puantaj", x: 40, y: 52, r: -4 },
  { who: "Mert", text: "poşet bitti!!", tidy: "Vardiya notu: poşet bitti", where: "Notlar", x: 0, y: 66, r: -2 },
  { who: "Emre", text: "program fotoğrafı bulanık", tidy: "Hafta yayınlandı, herkes görüyor", where: "Duyuru", x: 38, y: 82, r: 6 },
];

export default function ChaosOpening() {
  const [tidy, setTidy] = useState(false);
  return (
    <Shell className="bg-night stage">
      <Container className="grid items-center gap-8 py-9 text-milk sm:gap-12 sm:py-20 lg:grid-cols-2">
        <div className="min-w-0">
          <h1 className="break-words font-display text-[clamp(2.5rem,6vw,5.5rem)] font-extrabold leading-[0.98] tracking-[-0.04em]">
            <Words text="Vardiya mesajda, puantaj defterde, liste kimde?" accent="liste kimde?" />
          </h1>
          <p className="anim-enter mt-5 sm:mt-6 max-w-[50ch] text-lead text-foam-ink" style={{ animationDelay: "300ms" }}>
            Ekip dağınıklıktan yorulur, işten değil. Shiftle aynı soruların cevabını tek yere koyar, Türkiye&apos;nin mesai kurallarıyla.
          </p>
          <div className="anim-enter mt-6 sm:mt-8 flex flex-col gap-3 sm:flex-row" style={{ animationDelay: "380ms" }}>
            <ButtonLink href={REGISTER_URL} variant="on-dark" size="lg">Ücretsiz başla</ButtonLink>
            <button
              type="button"
              aria-pressed={tidy}
              onClick={() => setTidy((v) => !v)}
              className="btn btn-ghost inline-flex h-14 items-center justify-center rounded-full px-7 font-semibold"
            >
              {tidy ? "Eski hâline dön" : "Dağınıklığı topla"}
            </button>
          </div>
          <p className="mt-4 text-sm text-foam-ink">Mesajlar temsilidir.</p>
        </div>

        <ul aria-live="polite" className="relative h-[30rem] min-w-0 sm:h-[34rem]">
          {MSGS.map((m, i) => (
            <li
              key={m.tidy}
              className={clsx("chaos absolute w-[64%] rounded-3xl p-4 shadow-frame", tidy ? "bg-crema text-espresso" : "bg-milk text-espresso")}
              style={
                {
                  "--i": i,
                  left: tidy ? "0%" : `${m.x * 0.7}%`,
                  top: tidy ? `${i * 16.8}%` : `${m.y}%`,
                  width: tidy ? "100%" : undefined,
                  rotate: tidy ? "0deg" : `${m.r}deg`,
                  padding: tidy ? "0.875rem 1rem" : undefined,
                } as CSSProperties
              }
            >
              <span className="block text-xs font-semibold">{tidy ? m.where : m.who}</span>
              <span className="block text-base font-semibold leading-snug">{tidy ? m.tidy : m.text}</span>
            </li>
          ))}
        </ul>
      </Container>
    </Shell>
  );
}
