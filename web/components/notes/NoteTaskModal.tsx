"use client";

import { useState } from "react";
import { createTask } from "@/lib/api-client";
import { addDaysIso, todayIso } from "@/lib/date";
import { taskDraft } from "@/lib/notes";
import type { PositionDto, ShiftNoteDto, StaffDto } from "@/lib/types";
import { Alert, Button, Field, Input, Modal, ModalBody, ModalFooter, SegmentedControl, Select } from "@/components/ui";

// Nottan görev: başlık hazır gelir, kime ve ne zamana olduğu seçilir. Kalanı görev panosundadır.
export default function NoteTaskModal({
  note,
  staff,
  positions,
  onClose,
  onCreated,
}: {
  note: ShiftNoteDto;
  staff: StaffDto[];
  positions: PositionDto[];
  onClose: () => void;
  onCreated: () => void;
}) {
  const draft = taskDraft(note);
  const today = todayIso();
  const tomorrow = addDaysIso(today, 1);
  const [title, setTitle] = useState(draft.title);
  const [assignee, setAssignee] = useState(""); // "u:<id>" | "p:<id>" | ""
  const [when, setWhen] = useState<"today" | "tomorrow" | "other">("tomorrow");
  const [other, setOther] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await createTask({
        branchId: note.branchId,
        title: title.trim(),
        description: draft.description,
        priority: 1,
        category: draft.category,
        assignedUserId: assignee.startsWith("u:") ? assignee.slice(2) : null,
        assignedPositionId: assignee.startsWith("p:") ? assignee.slice(2) : null,
        dueDate: when === "today" ? today : when === "tomorrow" ? tomorrow : other || null,
        noteId: note.id,
      });
      onCreated();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Görev açılamadı.");
      setSaving(false);
    }
  }

  return (
    <Modal title="Nottan görev aç" onClose={onClose}>
      <form onSubmit={save}>
        <ModalBody>
          {error && <Alert tone="danger">{error}</Alert>}
          {note.managersOnly && (
            <Alert tone="warning">Bu not yalnız yöneticilere açık. Görevin başlığını ve açıklamasını atadığın kişi de görür.</Alert>
          )}
          <Field label="Görev" htmlFor="note-task-title">
            <Input id="note-task-title" required maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} />
          </Field>
          <Field label="Kim yapacak?" htmlFor="note-task-who">
            <Select id="note-task-who" value={assignee} onChange={(e) => setAssignee(e.target.value)}>
              <option value="">Ekipten biri</option>
              <optgroup label="Personel">
                {staff.map((s) => <option key={s.id} value={`u:${s.id}`}>{s.fullName}</option>)}
              </optgroup>
              <optgroup label="Pozisyon">
                {positions.map((p) => <option key={p.id} value={`p:${p.id}`}>{p.name}</option>)}
              </optgroup>
            </Select>
          </Field>
          <Field label="Ne zamana?">
            <SegmentedControl
              label="Ne zamana"
              value={when}
              onChange={setWhen}
              options={[{ value: "today", label: "Bugün" }, { value: "tomorrow", label: "Yarın" }, { value: "other", label: "Başka gün" }]}
            />
            {when === "other" && (
              <Input
                type="date"
                aria-label="Görevin günü"
                className="mt-2"
                required
                min={today}
                value={other}
                onChange={(e) => setOther(e.target.value)}
              />
            )}
          </Field>
        </ModalBody>
        <ModalFooter>
          <Button type="button" variant="secondary" onClick={onClose}>Vazgeç</Button>
          <Button type="submit" loading={saving} disabled={!title.trim()}>Görev aç</Button>
        </ModalFooter>
      </form>
    </Modal>
  );
}
