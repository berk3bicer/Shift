"use client";

import { useState } from "react";
import { Camera, Trash2 } from "lucide-react";
import { cn } from "@/lib/cn";
import { formatInstant } from "@/lib/date";
import type { TaskItemDto } from "@/lib/types";
import { Button, Checkbox } from "@/components/ui";

// Tamamlananları toplu silme. Hepsi seçili açılır: çoğu zaman sütun boşaltılır, kalacak olana dokunulup
// seçimden çıkarılır. Birkaçını silmek isteyen önce "Tümünü seç"i kaldırır.
export default function DoneTaskPicker({
  tasks,
  onCancel,
  onDelete,
}: {
  tasks: TaskItemDto[];
  onCancel: () => void;
  onDelete: (ids: string[]) => void; // onayı ve silmeyi pano yapar
}) {
  const [picked, setPicked] = useState(() => new Set(tasks.map((t) => t.id)));
  // Pencere açıkken listeden düşen görev sayılmaz, yeni tamamlanan kendiliğinden seçilmez.
  const ids = tasks.filter((t) => picked.has(t.id)).map((t) => t.id);
  const all = ids.length === tasks.length;

  const toggle = (id: string) =>
    setPicked((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  return (
    <div>
      <div className="sticky top-(--shell-top) z-10 -mx-4 mb-2 space-y-2.5 border-b border-line bg-canvas px-4 py-2.5 lg:mx-0 lg:rounded-xl lg:border lg:bg-surface lg:px-3.5">
        <div className="flex items-center justify-between gap-3">
          <label className="flex min-h-8 cursor-pointer items-center gap-2.5 text-sm font-medium text-ink touch:min-h-10">
            <Checkbox checked={all} onChange={() => setPicked(all ? new Set() : new Set(tasks.map((t) => t.id)))} />
            Tümünü seç
          </label>
          <span role="status" className="text-[13px] tabular-nums text-muted">
            {tasks.length} görevden {ids.length} seçili
          </span>
        </div>
        <div className="flex gap-2">
          <Button type="button" variant="secondary" size="sm" className="flex-1" onClick={onCancel}>
            Vazgeç
          </Button>
          <Button type="button" variant="danger" size="sm" className="flex-1" leftIcon={<Trash2 />} disabled={ids.length === 0} onClick={() => onDelete(ids)}>
            {ids.length > 0 ? `${ids.length} görevi sil` : "Görev seç"}
          </Button>
        </div>
      </div>

      <ul className="space-y-2">
        {tasks.map((t) => {
          const on = picked.has(t.id);
          const who = t.assignedUserName ?? t.assignedPositionName;
          return (
            <li key={t.id}>
              <label
                className={cn(
                  "flex cursor-pointer items-start gap-3 rounded-xl border px-3.5 py-3 transition-colors duration-150",
                  on ? "border-line-strong bg-surface" : "border-line bg-transparent",
                )}
              >
                <Checkbox className="mt-0.5" checked={on} onChange={() => toggle(t.id)} />
                <span className="min-w-0 flex-1">
                  <span className="block break-words text-sm font-medium text-ink">{t.title}</span>
                  <span className="mt-0.5 flex flex-wrap items-center gap-x-2.5 text-xs text-muted">
                    {who && <span>{who}</span>}
                    {t.completedAt && <span className="tabular-nums">{formatInstant(t.completedAt)}</span>}
                    {t.photoUrl && (
                      <span className="inline-flex items-center gap-1">
                        <Camera aria-hidden="true" className="size-3.5" />
                        Fotoğraflı
                      </span>
                    )}
                  </span>
                </span>
              </label>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
