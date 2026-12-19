"use client";

import { useState } from "react";
import type { ShiftNoteDto, BranchDto } from "@/lib/types";
import { createShiftNote, deleteShiftNote } from "@/lib/api-client";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight, NotebookPen, Trash2 } from "lucide-react";
import { Alert, Avatar, PageHeader, Button, Card, EmptyState, IconButton, Textarea } from "@/components/ui";
import { addDaysIso, formatDayLong, todayIso } from "@/lib/date";

const errMsg = (e: unknown) => (e instanceof Error ? e.message : "");

export default function ShiftNotesBoard({
  initialNotes,
  branch,
  noteDate,
  currentUserId,
  currentUserRoles,
}: {
  initialNotes: ShiftNoteDto[];
  branch: BranchDto;
  noteDate: string;
  currentUserId: string;
  currentUserRoles: string[];
}) {
  const router = useRouter();
  const [notes, setNotes] = useState<ShiftNoteDto[]>(initialNotes);
  const [newContent, setNewContent] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Gün 17 - Capability (Yetenek) Mantığı:
  // UI'da "silebilir mi?" kararını rol üzerinden türetiyoruz. Backend de aynısını yapacak.
  const canDeleteAny = currentUserRoles.includes("Owner") || currentUserRoles.includes("Manager");

  const goToDay = (iso: string) => {
    router.push(iso === todayIso() ? "/shift-notes" : `/shift-notes?date=${iso}`);
  };

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newContent.trim()) return;

    setIsSubmitting(true);
    setError(null);

    const tempId = "mock-sn-" + Date.now();
    const newNote: ShiftNoteDto = {
      id: tempId,
      branchId: branch.id,
      noteDate,
      content: newContent.trim(),
      createdByUserId: currentUserId,
      createdByUserName: "Sen", // optimistic geçici ad; refresh'te gerçek ad gelir
      createdAt: new Date().toISOString()
    };

    // Optimistic UI update: Yeni notu akışa ekle (Üste ekleyelim)
    setNotes(prev => [newNote, ...prev]);
    setNewContent("");

    try {
      await createShiftNote({
        branchId: branch.id,
        noteDate,
        content: newNote.content
      });

      if (process.env.NEXT_PUBLIC_USE_MOCK !== "true") {
        router.refresh();
      }
    } catch (err) {
      setError(errMsg(err) || "Not eklenemedi");
      // Rollback
      setNotes(prev => prev.filter(n => n.id !== tempId));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteNote = async (id: string) => {
    const previousNotes = [...notes];
    
    // Optimistic Delete
    setNotes(prev => prev.filter(n => n.id !== id));

    try {
      await deleteShiftNote(id);
      if (process.env.NEXT_PUBLIC_USE_MOCK !== "true") {
        router.refresh();
      }
    } catch (err) {
      setError(errMsg(err) || "Not silinemedi");
      setNotes(previousNotes); // Rollback
    }
  };

  // Notları tarihe göre yeniden eskiye (en son yazılan en üstte) sırala
  const sortedNotes = [...notes].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  const timeOf = (iso: string) =>
    new Date(iso).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Istanbul" });

  return (
    <div className="max-w-3xl">
      <PageHeader
        title="Vardiya Defteri"
        description="Vardiyalar arası devir notları ve gelişmeler."
      >
        <div className="flex flex-wrap items-center gap-2">
          <IconButton type="button" variant="secondary" label="Önceki gün" onClick={() => goToDay(addDaysIso(noteDate, -1))}>
            <ChevronLeft />
          </IconButton>
          <span className="min-w-36 text-center text-sm font-medium text-ink">{formatDayLong(noteDate)}</span>
          <IconButton type="button" variant="secondary" label="Sonraki gün" onClick={() => goToDay(addDaysIso(noteDate, 1))}>
            <ChevronRight />
          </IconButton>
          {noteDate !== todayIso() && (
            <Button type="button" variant="secondary" size="sm" onClick={() => goToDay(todayIso())}>
              Bugün
            </Button>
          )}
        </div>
      </PageHeader>

      <div className="space-y-6">
        {error && (
          <Alert tone="danger" onDismiss={() => setError(null)}>
            {error}
          </Alert>
        )}

        <Card>
          <form onSubmit={handleAddNote} className="space-y-3 p-4">
            <Textarea
              value={newContent}
              onChange={(e) => setNewContent(e.target.value)}
              placeholder="Bir sonraki vardiya için not bırak..."
              aria-label="Yeni not"
              required
            />
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs text-muted">Notlar düzenlenemez. Yanlışsa silip yenisini ekle.</span>
              <Button type="submit" loading={isSubmitting} disabled={!newContent.trim()}>
                Notu kaydet
              </Button>
            </div>
          </form>
        </Card>

        {sortedNotes.length === 0 ? (
          <EmptyState bordered icon={<NotebookPen />} title="Bu gün için not yok" description="Yazdığın notlar burada görünür." />
        ) : (
          <Card>
            <ul className="divide-y divide-line">
              {sortedNotes.map((note) => {
                const canDelete = canDeleteAny || note.createdByUserId === currentUserId;
                return (
                  <li key={note.id} className="flex gap-3 px-5 py-3.5">
                    <Avatar name={note.createdByUserName} size="sm" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-medium text-ink">
                          {note.createdByUserName ?? "Bilinmeyen kullanıcı"}
                        </span>
                        <span className="text-xs tabular-nums text-faint">{timeOf(note.createdAt)}</span>
                      </div>
                      <p className="mt-1 whitespace-pre-wrap text-sm text-ink-soft">{note.content}</p>
                    </div>
                    {canDelete && (
                      <IconButton type="button" size="sm" label="Notu sil" onClick={() => handleDeleteNote(note.id)}>
                        <Trash2 />
                      </IconButton>
                    )}
                  </li>
                );
              })}
            </ul>
          </Card>
        )}
      </div>
    </div>
  );
}
