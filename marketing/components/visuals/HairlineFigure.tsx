"use client";

import { useEffect, useRef } from "react";
import HL from "./hairline-kernel";
import raf from "./figure-raf";
import dolap from "./figure-dolap";

// Yayında olmayan modüllerin görseli: çizgi figür (arayüz değil, temsilî çizim).
const FIGURES = {
  raf: { mount: raf, label: "Temsilî çizim: raftaki kavanozlardan birinin seviyesi asgari çizginin altında" },
  dolap: { mount: dolap, label: "Temsilî çizim: kapağı aralık, üç raflı soğutucu dolap" },
};

export default function HairlineFigure({ name }: { name: keyof typeof FIGURES }) {
  const stage = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const read = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!stage.current || !svg.current || !read.current) return;
    HL.inject(document);
    const figure = FIGURES[name].mount({ stage: stage.current, svg: svg.current, read: read.current });
    return figure.destroy;
  }, [name]);

  return (
    <div>
      <div ref={stage} data-hairline="" role="img" aria-label={FIGURES[name].label} className="hairline relative mx-auto aspect-[5/4] w-full max-w-[640px]">
        <svg ref={svg} viewBox="0 0 400 320" />
      </div>
      <p className="mt-2 text-center text-sm text-muted">
        Temsilî çizim, ürün ekranı değil. <span ref={read} />
      </p>
    </div>
  );
}
