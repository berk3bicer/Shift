"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { NotebookPen, Trash2 } from "lucide-react";
import { createShiftNote, deleteShiftNote } from "@/lib/api-client";
import { addDaysIso, formatDayLong } from "@/lib/date";
import type { ShiftNoteDto } from "@/lib/types";
import { Alert, Avatar, Button, Card, EmptyState, Field, IconButton, Textarea, useConfirm } from "@/components/ui";

const MAX = 2000; // sunucudaki sınırla aynı

const timeOf = (iso: string) =>
  new Date(iso).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Istanbul" });

// Personel vardiya defteri. Herkes şubesinin notlarını okur, yalnız kendi notunu siler.
export default function StaffNotes({
  notes,
  branchId,
  today,
  userId,
}: {
  notes: ShiftNoteDto[]; // sunucu sırası: yeni → eski
  branchId: string;
  today: string;
  userId: string;
}) {
  const router = useRouter();
  const { confirm, confirmDialog } = useConfirm();
  const [content, setContent] = useState("");
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    const text = content.trim();
    if (!text) return;
    setSaving(true);
    setError(null);
    try {
      await createShiftNote({ branchId, noteDate: today, content: text });
      setContent("");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Not eklenemedi."); // yazılan metin kutuda kalır
    } finally {
      setSaving(false);
    }
  }

  async function remove(id: string) {
    const ok = await confirm({
      title: "Notu sil",
      description: "Not ekibin defterinden de kalkar.",
      confirmLabel: "Sil",
      tone: "danger",
    });
    if (!ok) return;
    setDeletingId(id);
    setError(null);
    try {
      await deleteShiftNote(id);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Not silinemedi.");
    } finally {
      setDeletingId(null);
    }
  }

  const days = [...new Set(notes.map((n) => n.noteDate))];
  const dayLabel = (iso: string) =>
    iso === today ? "Bugün" : iso === addDaysIso(today, -1) ? "Dün" : formatDayLong(iso);

  return (
    <div className="space-y-6">
      {confirmDialog}
      {error && (
        <Alert tone="danger" onDismiss={() => setError(null)}>
          {error}
        </Alert>
      )}

      <Card className="p-4">
        <form onSubmit={add} className="space-y-3">
          <Field label="Yeni not" htmlFor="staff-note" hint="Yöneticine bildirim gider. Not sonradan düzenlenemez.">
            <Textarea
              id="staff-note"
              required
              rows={3}
              maxLength={MAX}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Örn: Yulaf sütü bitti, sipariş verilmeli"
            />
          </Field>
          <Button type="submit" size="lg" fullWidth loading={saving} disabled={!content.trim()}>
            Notu kaydet
          </Button>
        </form>
      </Card>

      {notes.length === 0 ? (
        <EmptyState
          bordered
          icon={<NotebookPen />}
          title="Henüz not yok"
          description="Sen ya da bir arkadaşın not bıraktığında burada görünür."
        />
      ) : (
        days.map((day) => (
          <section key={day} className="space-y-3">
            <h2 className="text-heading text-ink">{dayLabel(day)}</h2>
            <Card>
              <ul className="divide-y divide-line">
                {notes.filter((n) => n.noteDate === day).map((n) => (
                  <li key={n.id} className={`flex gap-3 px-4 py-3.5 ${deletingId === n.id ? "opacity-60" : ""}`}>
                    <Avatar name={n.createdByUserName} size="sm" />
                    <div className="min-w-0 flex-1">
                      <p className="flex flex-wrap items-baseline gap-x-2">
                        <span className="text-sm font-medium text-ink">
                          {n.createdByUserId === userId ? "Sen" : (n.createdByUserName ?? "Eski çalışan")}
                        </span>
                        <span className="text-xs tabular-nums text-muted">{timeOf(n.createdAt)}</span>
                      </p>
                      <p className="mt-1 whitespace-pre-wrap break-words text-sm text-ink-soft">{n.content}</p>
                    </div>
                    {n.createdByUserId === userId && (
                      <IconButton
                        type="button"
                        size="lg"
                        label="Notu sil"
                        disabled={deletingId === n.id}
                        onClick={() => remove(n.id)}
                      >
                        <Trash2 />
                      </IconButton>
                    )}
                  </li>
                ))}
              </ul>
            </Card>
          </section>
        ))
      )}
    </div>
  );
}
