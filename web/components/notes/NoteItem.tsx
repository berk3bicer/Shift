"use client";

import { ListPlus, Lock, Trash2 } from "lucide-react";
import { formatDayShort, formatInstant, formatInstantTime, todayIso } from "@/lib/date";
import { NOTE_CATEGORY, dueLabel, isOpenNote } from "@/lib/notes";
import { TASK_STATUS, metaOr } from "@/lib/status";
import { NoteCategory, type ShiftNoteDto } from "@/lib/types";
import { Avatar, Badge, Button, IconButton } from "@/components/ui";

// Defterdeki tek not. Düğmeler yalnız verilen işlem kadar çıkar (personelde görev açma yoktur).
export default function NoteItem({
  note,
  userId,
  showDay = false,
  markNew = true,
  busy = false,
  onResolve,
  onTask,
  onDelete,
}: {
  note: ShiftNoteDto;
  userId: string;
  showDay?: boolean;
  markNew?: boolean; // arşivde eski notlar "Yeni" görünmesin
  busy?: boolean;
  onResolve?: (resolved: boolean) => void;
  onTask?: () => void;
  onDelete?: () => void;
}) {
  const meta = NOTE_CATEGORY[note.category];
  const open = isOpenNote(note);
  const { task } = note;
  const actions = (onResolve && (open || note.resolvedAt)) || (onTask && !task && !note.resolvedAt);

  return (
    <li className={`flex gap-3 px-4 py-3.5 transition-opacity sm:px-5 ${busy ? "opacity-60" : ""}`}>
      <Avatar name={note.createdByUserName} size="sm" />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="text-sm font-medium text-ink">
            {note.createdByUserId === userId ? "Sen" : (note.createdByUserName ?? "Eski çalışan")}
          </span>
          <span className="text-xs tabular-nums text-muted">
            {showDay ? `${formatDayShort(note.noteDate)} ` : ""}
            {formatInstantTime(note.createdAt)}
          </span>
          {note.category !== NoteCategory.Handover && <Badge tone={meta.tone}>{meta.label}</Badge>}
          {note.managersOnly && <Badge icon={<Lock />}>Yöneticilere özel</Badge>}
          {markNew && !note.readByMe && <Badge tone="accent">Yeni</Badge>}
        </div>
        {note.subject && <p className="mt-1.5 break-words text-sm font-semibold text-ink">{note.subject}</p>}
        {note.content && <p className="mt-1 whitespace-pre-wrap break-words text-sm text-ink-soft">{note.content}</p>}

        {task && (
          <p className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted">
            <Badge tone={metaOr(TASK_STATUS, task.status).tone} dot>{metaOr(TASK_STATUS, task.status).label}</Badge>
            <span>
              Görev: {task.assignee ?? "ekipten biri"}
              {task.dueDate ? `, ${dueLabel(task.dueDate, todayIso())}` : ""}
            </span>
          </p>
        )}
        {note.resolvedAt && (
          <p className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted">
            <Badge tone="success" dot>{meta.done}</Badge>
            <span className="tabular-nums">{[note.resolvedByName, formatInstant(note.resolvedAt)].filter(Boolean).join(", ")}</span>
          </p>
        )}
        {note.readers.length > 0 && <p className="mt-2 text-xs text-muted">Okuyan: {note.readers.join(", ")}</p>}

        {actions && (
          <div className="mt-2.5 flex flex-wrap gap-2">
            {onResolve && (open || note.resolvedAt) && (
              <Button type="button" size="sm" variant={open ? "secondary" : "ghost"} disabled={busy} onClick={() => onResolve(open)}>
                {open ? meta.done : "Geri al"}
              </Button>
            )}
            {onTask && !task && !note.resolvedAt && (
              <Button type="button" size="sm" variant="secondary" leftIcon={<ListPlus />} disabled={busy} onClick={onTask}>
                Görev aç
              </Button>
            )}
          </div>
        )}
      </div>
      {onDelete && (
        <IconButton type="button" size="sm" label="Notu sil" disabled={busy} onClick={onDelete}>
          <Trash2 />
        </IconButton>
      )}
    </li>
  );
}
