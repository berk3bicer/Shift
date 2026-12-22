import { ExternalLink } from "lucide-react";
import type { TrainingCardDto } from "@/lib/types";

/** Kartın içeriği: adımlar, fotoğraflar, video. Panel ve personel ekranı aynı parçayı çizer. */
export default function CardBody({ card }: { card: TrainingCardDto }) {
  return (
    <div className="space-y-4">
      <ol className="space-y-2.5">
        {card.steps.map((s, i) => (
          <li key={i} className="flex gap-3 text-[15px] leading-6 text-ink">
            <span className="w-4 shrink-0 text-right font-medium tabular-nums text-muted">{i + 1}</span>
            <span className="min-w-0 break-words">{s}</span>
          </li>
        ))}
      </ol>
      {card.photos.length > 0 && (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {card.photos.map((p, i) => (
            <a key={p.id} href={p.url} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-lg border border-line">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.url} alt={`${card.title}: ${i + 1}. örnek fotoğraf`} className="aspect-[4/3] w-full object-cover" />
            </a>
          ))}
        </div>
      )}
      {card.videoUrl && (
        <a
          href={card.videoUrl}
          target="_blank"
          rel="noreferrer noopener"
          className="inline-flex min-h-10 items-center gap-1.5 text-sm font-medium text-ink underline underline-offset-2"
        >
          Videoyu izle <ExternalLink aria-hidden="true" className="size-4" />
        </a>
      )}
    </div>
  );
}
