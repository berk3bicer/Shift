"use client";

import { Camera } from "lucide-react";
import type { ChecklistRunDto, ChecklistRunItemDto } from "@/lib/types";
import { CHECKLIST_TYPE, metaOr } from "@/lib/status";
import { Badge, Card, Checkbox, Spinner } from "@/components/ui";

const timeOf = (iso: string) =>
  new Date(iso).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Istanbul" });

// Başlatılmış bir liste: ilerleme, maddeler, kim/ne zaman ve kanıt fotoğrafı.
// Yönetim paneli ve personel ekranı aynı kartı kullanır.
export default function ChecklistRunCard({
  run,
  uploadingItemId,
  onToggle,
  onPhoto,
}: {
  run: ChecklistRunDto;
  uploadingItemId: string | null;
  onToggle: (runId: string, item: ChecklistRunItemDto) => void;
  onPhoto: (runId: string, item: ChecklistRunItemDto, file: File) => void;
}) {
  const isCompleted = !!run.completedAt;
  const checked = run.items.filter((i) => i.isChecked).length;
  const total = run.items.length;
  const progress = total ? Math.round((checked / total) * 100) : 0;
  const meta = metaOr(CHECKLIST_TYPE, run.type);

  return (
    <Card className="overflow-hidden">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3.5">
        <Badge tone={meta.tone}>{meta.label}</Badge>
        <h3 className="min-w-0 flex-1 text-sm font-medium text-ink">{run.checklistName}</h3>
        <div className="flex w-full items-center gap-2.5 sm:w-52">
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-subtle">
            <div
              className="h-full rounded-full bg-success transition-[width] duration-500 ease-[var(--ease-out)] motion-reduce:transition-none"
              style={{ width: `${progress}%` }}
            />
          </div>
          <span className="text-xs tabular-nums text-muted">
            {checked}/{total}
          </span>
        </div>
        {isCompleted ? (
          <Badge tone="success" dot>
            Tamamlandı{run.completedByUserName ? ` · ${run.completedByUserName}` : ""}
          </Badge>
        ) : (
          <span className="text-xs text-muted">
            {timeOf(run.startedAt)}
            {run.startedByUserName ? ` · ${run.startedByUserName}` : ""}
          </span>
        )}
      </div>

      <ul className="divide-y divide-line border-t border-line">
        {run.items.map((item) => (
          <li key={item.id} className="px-5 py-3">
            <div className="flex items-start gap-3">
              <label className="flex min-w-0 flex-1 cursor-pointer items-start gap-3">
                <Checkbox
                  className="mt-0.5"
                  checked={item.isChecked}
                  onChange={() => onToggle(run.id, item)}
                />
                <span className="min-w-0">
                  <span
                    data-on={item.isChecked}
                    className={`ui-strike inline text-sm ${item.isChecked ? "text-muted" : "text-ink"}`}
                  >
                    {item.text}
                  </span>
                  {item.isChecked && item.checkedByUserName && (
                    <span className="mt-0.5 block text-xs text-muted">
                      {item.checkedByUserName}
                      {item.checkedAt && ` · ${timeOf(item.checkedAt)}`}
                    </span>
                  )}
                </span>
              </label>

              {uploadingItemId === item.id ? (
                <span className="flex size-8 items-center justify-center max-sm:size-10">
                  <Spinner />
                </span>
              ) : (
                <label
                  className="flex size-8 max-sm:size-10 shrink-0 cursor-pointer items-center justify-center rounded-lg text-muted transition-colors focus-within:ring-2 focus-within:ring-accent/60 hover:bg-ink/[0.05] hover:text-ink"
                  title="Kanıt fotoğrafı yükle"
                >
                  <Camera className="size-4" />
                  <span className="sr-only">Kanıt fotoğrafı yükle</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="sr-only"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = "";
                      if (file) onPhoto(run.id, item, file);
                    }}
                  />
                </label>
              )}
            </div>

            {item.attachments.length > 0 && (
              <div className="ml-7 mt-2.5 flex flex-wrap gap-2">
                {item.attachments.map((att) => (
                  <a
                    key={att.id}
                    href={att.downloadUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="block w-32 overflow-hidden rounded-lg border border-line"
                    title={att.fileName ?? "Kanıt"}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={att.downloadUrl} alt="Kontrol kanıtı" className="h-20 w-full object-cover" />
                  </a>
                ))}
              </div>
            )}
          </li>
        ))}
      </ul>
    </Card>
  );
}
