"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ListChecks } from "lucide-react";
import { moveTask } from "@/lib/api-client";
import { CATEGORY_LABEL } from "@/lib/taskMeta";
import { TASK_PRIORITY, TASK_STATUS, metaOr } from "@/lib/status";
import { useReveal } from "@/lib/use-reveal";
import { Alert, Badge, Button, Card, EmptyState, type ButtonVariant } from "@/components/ui";
import TaskDue from "@/components/tasks/TaskDue";
import type { TaskItemDto } from "@/lib/types";

// Personel "Görevlerim" — GET /tasks/mine (kendine ya da pozisyonuna atanmış). Move ucu (POST /tasks/{id}/move)
// Staff'a açık → görev ilerletilebilir (Yapılacak → Devam → Tamamlandı).

// Sonraki durum: ToDo→InProgress→Done; Done ise geri açma (reopen → InProgress).
const NEXT: Record<number, { status: number; label: string; variant: ButtonVariant }> = {
  0: { status: 1, label: "Başla", variant: "primary" },
  1: { status: 2, label: "Tamamla", variant: "success" },
  2: { status: 1, label: "Geri aç", variant: "secondary" },
};

export default function StaffTasks({ initialTasks }: { initialTasks: TaskItemDto[] }) {
  const router = useRouter();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const errorRef = useReveal(error);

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

  return (
    <div className="space-y-3">
      {error && <Alert ref={errorRef} tone="danger">{error}</Alert>}
      <ul className="space-y-3">
        {initialTasks.map((t) => {
          const next = NEXT[t.status];
          const done = t.status === 2;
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
                  <Badge tone={st.tone} dot>
                    {st.label}
                  </Badge>
                  <TaskDue task={t} />
                </div>
                {next && (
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
              </Card>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
