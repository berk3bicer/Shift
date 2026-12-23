import type { CSSProperties } from "react";
import clsx from "clsx";
import { Pause, Play } from "lucide-react";

// Kahraman hikâyesinin bölümleri. Basınca o bölüm oynar, oynarken basınca durur.
export const CHAPTERS = [
  { title: "Açık vardiyayı ver", text: "Pazar akşamı boş. Selin'in satırına bırakmak yeter.", ms: 3600 },
  { title: "Fazla saati önceden gör", text: "Elif 45 saati geçince çizelge söyler, kararı sen verirsin.", ms: 6200 },
  { title: "Haftayı yayınla", text: "Tek düğme. Herkes vardiyasını kendi telefonunda görür.", ms: 4600 },
  { title: "Gelemeyenin yerine bul", text: "Hakan cumartesi yok. Uygun olana sor, kabul eden alsın.", ms: 9400 },
];

export default function StoryRail({ chapter, playing, onPick }: { chapter: number; playing: boolean; onPick: (k: number) => void }) {
  const shown = CHAPTERS[Math.min(Math.max(chapter, 0), CHAPTERS.length - 1)];
  return (
    <div className="mb-3 sm:mb-6">
      <ol className="grid grid-cols-4 gap-2 sm:gap-6">
        {CHAPTERS.map((c, k) => {
          const on = playing && k === chapter;
          const Icon = on ? Pause : Play;
          return (
            <li key={c.title}>
              <button
                type="button"
                onClick={() => onPick(k)}
                aria-current={k === chapter ? "step" : undefined}
                aria-label={on ? `${c.title}: durdur` : `${c.title}: oynat`}
                className="group flex h-11 w-full flex-col justify-center text-left outline-offset-4 lg:h-auto lg:min-h-11 lg:justify-start"
              >
                <span aria-hidden="true" className="block h-0.5 w-full overflow-hidden rounded-full bg-espresso-line max-lg:h-1">
                  {(k < chapter || (k === chapter && !playing)) && <span className="block h-full bg-crema" />}
                  {on && <span className="rail-fill block h-full bg-crema" style={{ "--t": `${c.ms}ms` } as CSSProperties} />}
                </span>
                <span className={clsx("mt-3 hidden items-start justify-between gap-2 text-base font-semibold leading-snug transition-colors lg:flex", k === chapter ? "text-milk" : "text-foam-ink group-hover:text-milk")}>
                  {c.title}
                  <Icon aria-hidden="true" className={clsx("mt-1 size-3.5 shrink-0 transition-opacity", on ? "opacity-100" : "opacity-50 group-hover:opacity-100")} />
                </span>
                <span className="mt-1 hidden text-sm leading-snug text-foam-ink lg:block">{c.text}</span>
              </button>
            </li>
          );
        })}
      </ol>
      <p key={shown.title} className="anim-swap text-base font-semibold text-milk lg:hidden">{shown.title}</p>
    </div>
  );
}
