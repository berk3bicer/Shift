"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Camera, ListChecks, MessageSquareText } from "lucide-react";
import { moveTask, uploadPhoto } from "@/lib/api-client";
import { CATEGORY_LABEL } from "@/lib/taskMeta";
import { TASK_PRIORITY, TASK_STATUS, metaOr } from "@/lib/status";
import { useReveal } from "@/lib/use-reveal";
import { Alert, Badge, Button, Card, EmptyState, type ButtonVariant } from "@/components/ui";
import TaskDue from "@/components/tasks/TaskDue";
import TaskReply from "@/components/tasks/TaskReply";
import TaskReplyModal from "@/components/staff/TaskReplyModal";
import type { TaskItemDto } from "@/lib/types";
import { usePilot } from "@/components/shell/PilotContext";

// Personel "Görevlerim" — GET /tasks/mine (kendine ya da pozisyonuna atanmış). Move ucu (POST /tasks/{id}/move)
// Staff'a açık → görev ilerletilebilir (Yapılacak → Devam → Tamamlandı).

// Sonraki durum: ToDo→InProgress→Done; Done ise geri açma (reopen → InProgress).
const NEXT: Record<number, { status: number; label: string; variant: ButtonVariant }> = {
  0: { status: 1, label: "Başla", variant: "primary" },
  1: { status: 2, label: "Tamamla", variant: "success" },
  2: { status: 1, label: "Geri aç", variant: "secondary" },
};

export default function StaffTasks({ initialTasks }: { initialTasks: TaskItemDto[] }) {
  const pilot = usePilot();
  const router = useRouter();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const errorRef = useReveal(error);
  const fileRef = useRef<HTMLInputElement>(null);
  const [photoFor, setPhotoFor] = useState<TaskItemDto | null>(null);
  const [replyFor, setReplyFor] = useState<TaskItemDto | null>(null);

  function pickPhoto(task: TaskItemDto) {
    setPhotoFor(task);
    fileRef.current?.click();
  }

  // Fotoğraf isteyen görevde fotoğraf son adımdır: yüklenince görev de tamamlanır.
  async function addPhoto(file: File) {
    if (!photoFor) return;
    setBusyId(photoFor.id);
    setError(null);
    try {
      URL.revokeObjectURL(await uploadPhoto(file, "task", photoFor.id));
      if (photoFor.status === 1 && photoFor.requiresPhoto) await moveTask(photoFor.id, 2);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Fotoğraf yüklenemedi.");
    } finally {
      setBusyId(null);
      router.refresh();
    }
  }

  async function advance(task: TaskItemDto) {
    const next = NEXT[task.status];
    if (!next) return;
    setBusyId(task.id);
    setError(null);
    try {
      await moveTask(task.id, next.status);
      router.refresh(); // DB'den taze durum
    } catch (err) {
      setError(err instanceof Error ? err.message : "Görev güncellenemedi.");
    } finally {
      setBusyId(null);
    }
  }

  if (initialTasks.length === 0) {
    return (
      <EmptyState
        bordered
        icon={<ListChecks />}
        title="Görevin yok"
        description="Sana ya da pozisyonuna bir görev atandığında burada görünür."
      />
    );
  }

  const card = (t: TaskItemDto) => {
    const next = NEXT[t.status];
    const done = t.status === 2;
    const needsPhoto = !pilot && t.requiresPhoto && !t.photoUrl;
    const pr = metaOr(TASK_PRIORITY, t.priority);
    const st = metaOr(TASK_STATUS, t.status);
    return (
      <li key={t.id}>
        <Card className="space-y-3 p-4">
          <div>
            <p className={`text-[15px] font-semibold ${done ? "text-faint line-through" : "text-ink"}`}>
              {t.title}
            </p>
            {t.description && <p className="mt-1 text-sm text-muted">{t.description}</p>}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={pr.tone}>{pr.label}</Badge>
            <Badge tone="neutral">{CATEGORY_LABEL[t.category] ?? "Diğer"}</Badge>
            {!t.assignedUserId && t.assignedPositionName && (
              <Badge tone="neutral">{t.assignedPositionName} ekibine</Badge>
            )}
            <Badge tone={st.tone} dot className="panel:hidden!">
              {st.label}
            </Badge>
            <TaskDue task={t} />
            {needsPhoto && !done && <Badge tone="warning">Fotoğraf isteniyor</Badge>}
          </div>
          {t.photoUrl && (
            <a href={t.photoUrl} target="_blank" rel="noopener noreferrer" className="block">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={t.photoUrl} alt={`${t.title}: eklenen fotoğraf`} className="h-36 w-full rounded-lg border border-line object-cover" />
            </a>
          )}
          <TaskReply task={t} />
          {t.status === 1 && needsPhoto ? (
            <Button type="button" variant="success" size="lg" fullWidth leftIcon={<Camera />} loading={busyId === t.id} onClick={() => pickPhoto(t)}>
              Fotoğraf ekle ve tamamla
            </Button>
          ) : next && (
            <Button
              type="button"
              variant={next.variant}
              size="lg"
              fullWidth
              loading={busyId === t.id}
              onClick={() => advance(t)}
            >
              {next.label}
            </Button>
          )}
          {t.status > 0 && (
            <div className="-mb-2 flex flex-wrap gap-1">
              {!pilot && !(t.status === 1 && needsPhoto) && (
                <Button type="button" variant="ghost" size="lg" className="flex-1 px-2!" leftIcon={<Camera />} disabled={busyId !== null} onClick={() => pickPhoto(t)}>
                  {t.photoUrl ? "Fotoğrafı değiştir" : "Fotoğraf ekle"}
                </Button>
              )}
              <Button type="button" variant="ghost" size="lg" className="flex-1 px-2!" leftIcon={<MessageSquareText />} disabled={busyId !== null} onClick={() => setReplyFor(t)}>
                {t.reply ? "Cevabı düzenle" : "Cevap yaz"}
              </Button>
            </div>
          )}
        </Card>
      </li>
    );
  };

  return (
    <div className="space-y-3">
      {error && <Alert ref={errorRef} tone="danger">{error}</Alert>}
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) void addPhoto(file);
        }}
      />
      {/* Telefonda tek liste, panelde yöneticinin panosu gibi üç sütun. */}
      <ul className="space-y-3 panel:hidden">{initialTasks.map(card)}</ul>
      <div className="hidden items-start gap-4 panel:grid panel:grid-cols-3">
        {[0, 1, 2].map((id) => {
          const col = metaOr(TASK_STATUS, id);
          const tasks = initialTasks.filter((t) => t.status === id);
          return (
            <section key={id} className="rounded-2xl bg-ink/[0.035] p-2">
              <div className="flex items-center gap-2 px-2 pb-2.5 pt-1.5">
                <h2 className="text-sm font-semibold text-ink">{col.label}</h2>
                <span className="text-[13px] tabular-nums text-muted">{tasks.length}</span>
              </div>
              <ul className="space-y-3">{tasks.map(card)}</ul>
            </section>
          );
        })}
      </div>
      {replyFor && (
        <TaskReplyModal
          task={replyFor}
          canComplete={replyFor.status === 1 && !(replyFor.requiresPhoto && !replyFor.photoUrl)}
          onClose={() => setReplyFor(null)}
          onSaved={() => {
            setReplyFor(null);
            router.refresh();
          }}
        />
      )}
    </div>
  );
}
