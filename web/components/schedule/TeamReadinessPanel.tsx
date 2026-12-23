import Link from "next/link";
import type { ScheduleDocumentDto, SkillGapDto } from "@/lib/types";
import { formatDayShort, formatTime } from "@/lib/date";
import FoldCard from "./FoldCard";

// Plandaki ekip hazır mı: işi bilenin olmadığı saatler ve belgesi eksik kişiler.
// Yalnız bilgi verir, yayınlamayı durdurmaz.
export default function TeamReadinessPanel({ skills, documents }: { skills: SkillGapDto[]; documents: ScheduleDocumentDto[] }) {
  const gaps = skills.filter((s) => s.gaps.length > 0);
  if (gaps.length === 0 && documents.length === 0) return null; // hiç işaretlenmemiş iş burada değil, beceri tablosunda görünür
  const count = gaps.reduce((n, s) => n + s.gaps.length, 0);
  const summary = [
    gaps.length > 0 && `${count} aralıkta işi bilen kimse yok (${gaps.map((s) => s.title).join(", ")})`,
    ...documents.map((d) => `${d.people.length} kişide ${d.name} eksik`),
  ].filter(Boolean).join(", ");

  return (
    <FoldCard title="Ekibin hazırlığı" summary={summary}>
          <ul className="divide-y divide-line">
            {documents.map((d) => (
              <li key={d.typeId} className="px-4 py-3">
                <p className="text-sm font-medium text-ink">{d.name} eksik</p>
                <p className="mt-0.5 text-[13px] text-muted">{d.people.join(", ")}</p>
              </li>
            ))}
            {gaps.map((s) => (
              <li key={s.cardId} className="px-4 py-3">
                <p className="text-sm font-medium text-ink">{s.title}</p>
                <p className="mt-0.5 text-[13px] text-muted">
                  {s.knownBy.length > 0 ? `Bu şubede bilenler: ${s.knownBy.join(", ")}` : "Bu şubede bilen kimse yok"}
                </p>
                <ul className="mt-2 space-y-1">
                  {s.gaps.map((g) => (
                    <li key={g.start} className="text-[13px] leading-5 text-ink-soft">
                      <span className="font-medium tabular-nums text-ink">
                        {formatDayShort(g.start)} {formatTime(g.start)}–{formatTime(g.end)}
                      </span>
                      , vardiyada: {g.onShift.join(", ")}
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
          <p className="border-t border-line px-4 py-3 text-xs text-muted">
            Bilgi amaçlıdır, yayınlamayı engellemez. Kimin ne bildiği{" "}
            <Link href="/training" className="font-medium underline underline-offset-2">Eğitim ve Beceri</Link> sayfasında işaretlenir.
          </p>
    </FoldCard>
  );
}
