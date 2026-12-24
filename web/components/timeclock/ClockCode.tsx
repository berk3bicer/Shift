"use client";

import { useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";

// Kodun üç köşesindeki işaret: kod yokken yeri belli olsun.
const CORNERS = [[0, 0], [34, 0], [0, 34]].map(([x, y]) => `M${x} ${y}h7v7h-7zM${x + 1} ${y + 1}h5v5h-5zM${x + 2} ${y + 2}h3v3h-3z`).join("");

// Dönen kod. Yenisi yukarıdan aşağı inen bir tarama çizgisiyle eskisinin üstüne açılır.
// Kod yokken yalnız köşe işaretleri durur, ortasında nedeni yazar (children).
// Zemin rengi className'den gelir (bg-…); görsel aynı zemini taşır ki altındaki eski kod görünmesin.
export default function ClockCode({ image, className, children }: { image: string | null; className: string; children: ReactNode }) {
  const [shown, setShown] = useState<{ image: string | null; before: string | null }>({ image, before: null });
  if (image !== shown.image) setShown({ image, before: image && shown.image });

  return (
    <div className={cn("relative aspect-square w-full overflow-hidden", className)}>
      {shown.image ? (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element -- data URL, optimizasyon gereksiz */}
          {shown.before && <img src={shown.before} alt="" className="absolute inset-0 size-full" />}
          {/* eslint-disable-next-line @next/next/no-img-element -- data URL, optimizasyon gereksiz */}
          <img key={shown.image} src={shown.image} alt="Giriş-çıkış QR kodu" className="ui-code-in absolute inset-0 size-full bg-inherit" />
          <span key={`line-${shown.image}`} aria-hidden="true" className="ui-code-line" />
        </>
      ) : (
        <>
          <svg aria-hidden="true" viewBox="0 0 41 41" className="absolute inset-0 size-full fill-line-strong">
            <path fillRule="evenodd" d={CORNERS} />
          </svg>
          <div role="status" className="absolute inset-0 flex flex-col items-center justify-center gap-2 px-[8%] text-center">
            {children}
          </div>
        </>
      )}
    </div>
  );
}
