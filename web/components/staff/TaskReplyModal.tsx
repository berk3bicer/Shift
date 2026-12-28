"use client";

import { useState } from "react";
import { moveTask, replyTask } from "@/lib/api-client";
import type { TaskItemDto } from "@/lib/types";
import { Alert, Button, Field, Modal, ModalBody, ModalFooter, Textarea } from "@/components/ui";

const MAX = 500;

// Görevi yapanın yöneticiye cevabı. Devam eden görevde aynı pencereden görev de tamamlanır;
// fotoğraf isteniyorsa son adım fotoğraftır, burada yalnız kaydedilir.
export default function TaskReplyModal({
  task,
  canComplete,
  onClose,
  onSaved,
}: {
  task: TaskItemDto;
  canComplete: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [text, setText] = useState(task.reply ?? "");
  const [saving, setSaving] = useState<"save" | "complete" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const changed = text.trim() !== (task.reply ?? "");

  async function save(complete: boolean) {
    setSaving(complete ? "complete" : "save");
    setError(null);
    try {
      if (changed) await replyTask(task.id, text.trim());
      if (complete) await moveTask(task.id, 2);
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Cevap kaydedilemedi.");
      setSaving(null);
    }
  }

  return (
    <Modal title={task.reply ? "Cevabı düzenle" : "Cevap yaz"} description={task.title} onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void save(canComplete);
        }}
      >
        <ModalBody>
          {error && <Alert tone="danger">{error}</Alert>}
          <Field label="Cevabın" htmlFor="task-reply" hint="Yöneticiler görür.">
            <Textarea
              id="task-reply"
              rows={4}
              maxLength={MAX}
              autoFocus
              placeholder="Örn: Ürün az geldi, iki koli eksik."
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
          </Field>
        </ModalBody>
        <ModalFooter>
          {canComplete ? (
            <>
              <Button type="button" variant="secondary" loading={saving === "save"} disabled={!changed || saving !== null} onClick={() => save(false)}>
                Yalnız kaydet
              </Button>
              <Button type="submit" variant="success" loading={saving === "complete"} disabled={saving !== null || (!changed && !task.reply)}>
                Kaydet ve tamamla
              </Button>
            </>
          ) : (
            <>
              <Button type="button" variant="secondary" onClick={onClose}>Vazgeç</Button>
              <Button type="submit" loading={saving !== null} disabled={!changed}>Kaydet</Button>
            </>
          )}
        </ModalFooter>
      </form>
    </Modal>
  );
}
