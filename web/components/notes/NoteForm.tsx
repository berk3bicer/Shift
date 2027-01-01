"use client";

import { useState } from "react";
import { createShiftNote } from "@/lib/api-client";
import { NOTE_CATEGORIES, NOTE_CATEGORY } from "@/lib/notes";
import { NoteCategory } from "@/lib/types";
import { Alert, Button, Checkbox, Field, Input, SegmentedControl, Textarea } from "@/components/ui";

// Sunucudaki sınırlarla aynı.
const MAX = 2000;
const MAX_SUBJECT = 80;

// Yeni not. Arıza ve biten üründe önce cihaz/ürün adı sorulur; ad yeterlidir, açıklama şart değildir.
export default function NoteForm({
  branchId,
  noteDate,
  subjects,
  controlSize = "md",
  onSaved,
}: {
  branchId: string;
  noteDate: string | null; // null: günü sunucu bulur
  subjects: Partial<Record<NoteCategory, string[]>>;
  controlSize?: "md" | "lg";
  onSaved: (noteDate: string) => void;
}) {
  const [category, setCategory] = useState<NoteCategory>(NoteCategory.Handover);
  const [subject, setSubject] = useState("");
  const [content, setContent] = useState("");
  const [managersOnly, setManagersOnly] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const meta = NOTE_CATEGORY[category];
  const ready = content.trim() !== "" || (!!meta.subject && subject.trim() !== "");

  function pick(next: NoteCategory) {
    setCategory(next);
    setSubject("");
    // Olayda çoğu zaman bir kişinin adı geçer: gizli başlar, istenirse ekibe açılır.
    setManagersOnly(next === NoteCategory.Incident);
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!ready || saving) return;
    setSaving(true);
    setError(null);
    try {
      const saved = await createShiftNote({
        branchId, noteDate, category, managersOnly,
        content: content.trim(),
        subject: meta.subject ? subject.trim() || null : null,
      });
      setContent("");
      setSubject("");
      onSaved(saved.noteDate);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Not eklenemedi."); // yazılan metin kutuda kalır
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={save} className="space-y-3 p-4">
      <SegmentedControl
        label="Notun başlığı"
        value={category}
        onChange={pick}
        options={NOTE_CATEGORIES.map((c) => ({ value: c, label: NOTE_CATEGORY[c].label }))}
      />
      {meta.subject && (
        <Field label={meta.subject.label} htmlFor="note-subject">
          <Input
            id="note-subject"
            list="note-subjects"
            autoComplete="off"
            controlSize={controlSize}
            maxLength={MAX_SUBJECT}
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder={meta.subject.placeholder}
          />
          <datalist id="note-subjects">
            {(subjects[category] ?? []).map((s) => (
              <option key={s} value={s} />
            ))}
          </datalist>
        </Field>
      )}
      <Field label={meta.subject ? "Açıklama" : "Not"} htmlFor="note-content" optional={!!meta.subject}>
        <Textarea
          id="note-content"
          rows={3}
          maxLength={MAX}
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder={meta.placeholder}
        />
      </Field>
      <label className="flex cursor-pointer items-start gap-2.5 py-1 text-sm text-ink-soft">
        <Checkbox checked={managersOnly} onChange={(e) => setManagersOnly(e.target.checked)} />
        <span>
          Yalnız yöneticiler görsün
          <span className="block text-xs text-muted">Bir çalışan hakkında yazıyorsan işaretle. Müşterinin adını, telefonunu ya da sağlık bilgisini yazma.</span>
        </span>
      </label>
      {error && <Alert tone="danger" onDismiss={() => setError(null)}>{error}</Alert>}
      <Button type="submit" size={controlSize} fullWidth={controlSize === "lg"} loading={saving} disabled={!ready}>
        Notu kaydet
      </Button>
    </form>
  );
}
