"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronDown, GraduationCap } from "lucide-react";
import type { ScheduleDocumentDto, SkillGapDto } from "@/lib/types";
import { formatDayShort, formatTime } from "@/lib/date";
import { cn } from "@/lib/cn";
import { Card } from "@/components/ui";

// Plandaki ekip hazır mı: işi bilenin olmadığı saatler ve belgesi eksik kişiler.
// Yalnız bilgi verir, yayınlamayı durdurmaz.
export default function TeamReadinessPanel({ skills, documents }: { skills: SkillGapDto[]; documents: ScheduleDocumentDto[] }) {
  const [open, setOpen] = useState(false);
  const gaps = skills.filter((s) => s.gaps.length > 0);
  if (gaps.length === 0 && documents.length === 0) return null; // hiç işaretlenmemiş iş burada değil, beceri tablosunda görünür
  const count = gaps.reduce((n, s) => n + s.gaps.length, 0);
  const summary = [
    gaps.length > 0 && `${count} aralıkta işi bilen kimse yok (${gaps.map((s) => s.title).join(", ")})`,
    ...documents.map((d) => `${d.people.length} kişide ${d.name} eksik`),
  ].filter(Boolean).join(", ");

  return (
    <Card className="overflow-hidden">
      <button
        type="button"
        aria-expanded={open}
        aria-controls="ekip-hazirligi"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center gap-3 px-5 py-3.5 text-left transition-colors hover:bg-subtle"
      >
        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-subtle text-muted [&_svg]:size-4">
          <GraduationCap />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-heading text-ink">Ekibin hazırlığı</span>
          <span className="block text-[13px] text-muted">{summary}</span>
        </span>
        <span className="hidden shrink-0 text-[13px] font-medium text-ink-soft sm:block">{open ? "Gizle" : "Göster"}</span>
        <ChevronDown aria-hidden="true" className={cn("size-4 shrink-0 text-muted transition-transform duration-150", open && "rotate-180")} />
      </button>
      {open && (
        <div id="ekip-hazirligi" className="border-t border-line">
          <ul className="divide-y divide-line">
            {documents.map((d) => (
              <li key={d.typeId} className="px-5 py-3.5">
                <p className="text-sm font-medium text-ink">{d.name} eksik</p>
                <p className="mt-0.5 text-[13px] text-muted">{d.people.join(", ")}</p>
              </li>
            ))}
            {gaps.map((s) => (
              <li key={s.cardId} className="px-5 py-3.5">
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
          <p className="border-t border-line px-5 py-3 text-xs text-muted">
            Bilgi amaçlıdır, yayınlamayı engellemez. Kimin ne bildiği{" "}
            <Link href="/training" className="font-medium underline underline-offset-2">Eğitim ve Beceri</Link> sayfasında işaretlenir.
          </p>
        </div>
      )}
    </Card>
  );
}
