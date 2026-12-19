import type { CSSProperties } from "react";
import clsx from "clsx";

/** Başlık kelimeleri aşağıdan sırayla yükselir (saf CSS). `accent` içindeki kelimeler crema. */
export default function Words({ text, accent = "" }: { text: string; accent?: string }) {
  const marked = new Set(accent.split(" "));
  return text.split(" ").map((w, i) => (
    <span key={i}>
      <span className="word-mask">
        <span className={clsx("word", marked.has(w) && "text-crema")} style={{ "--i": i } as CSSProperties}>
          {w}
        </span>
      </span>{" "}
    </span>
  ));
}
