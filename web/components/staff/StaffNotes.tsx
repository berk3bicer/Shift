"use client";

import { NotebookPen } from "lucide-react";
import { byDay, dayLabel } from "@/lib/notes";
import type { NoteCategory, ShiftNoteDto } from "@/lib/types";
import { useReveal } from "@/lib/use-reveal";
import { Alert, Button, Card, CardHeader, EmptyState, useConfirm } from "@/components/ui";
import NoteForm from "@/components/notes/NoteForm";
import NoteItem from "@/components/notes/NoteItem";
import { useNoteActions } from "@/components/notes/useNoteActions";

// Personel vardiya defteri. Herkes şubesinin notlarını okur, arızayı/ürünü kapatır, yalnız kendi notunu siler.
export default function StaffNotes({
  notes,
  older,
  subjects,
  branchId,
  today,
  userId,
}: {
  notes: ShiftNoteDto[]; // sunucu sırası: yeni → eski
  older: ShiftNoteDto[]; // daha eski günlerden hâlâ bekleyen arıza ve ürünler
  subjects: Partial<Record<NoteCategory, string[]>>;
  branchId: string;
  today: string;
  userId: string;
}) {
  const { confirm, confirmDialog } = useConfirm();
  const { busyId, error, setError, refresh, read, resolve, remove } = useNoteActions(branchId);
  const errorRef = useReveal(error);
  const unread = notes.filter((n) => !n.readByMe);

  async function askDelete(id: string) {
    const ok = await confirm({ title: "Notu sil", description: "Not ekibin defterinden de kalkar.", confirmLabel: "Sil", tone: "danger" });
    if (ok) remove(id);
  }

  const item = (n: ShiftNoteDto, showDay = false) => (
    <NoteItem
      key={n.id}
      note={n}
      userId={userId}
      showDay={showDay}
      markNew={!showDay}
      busy={busyId === n.id}
      onResolve={(done) => resolve(n.id, done)}
      onDelete={n.createdByUserId === userId ? () => askDelete(n.id) : undefined}
    />
  );

  return (
    <div className="space-y-6 panel:lg:grid panel:lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)] panel:lg:items-start panel:lg:gap-6 panel:lg:space-y-0">
      {confirmDialog}
      {error && <Alert className="panel:lg:col-span-full" ref={errorRef} tone="danger" onDismiss={() => setError(null)}>{error}</Alert>}

      <Card>
        <NoteForm branchId={branchId} noteDate={null} subjects={subjects} controlSize="lg" onSaved={refresh} />
      </Card>

      <div className="space-y-6">
        {older.length > 0 && (
          <Card className="overflow-hidden">
            <CardHeader divider title="Bekleyenler" description="Daha önce yazılan arıza ve ürünler" />
            <ul className="divide-y divide-line">{older.map((n) => item(n, true))}</ul>
          </Card>
        )}

        {unread.length > 0 && (
          <Button type="button" variant="secondary" size="lg" fullWidth loading={busyId === "read"} onClick={() => read(unread.map((n) => n.id))}>
            {unread.length} yeni notu okudum
          </Button>
        )}

        {notes.length === 0 ? (
          <EmptyState
            bordered
            icon={<NotebookPen />}
            title="Bu hafta not yok"
            description="Sen ya da bir arkadaşın not bıraktığında burada görünür."
          />
        ) : (
          byDay(notes).map(([day, list]) => (
            <section key={day} className="space-y-3">
              <h2 className="text-heading text-ink">{dayLabel(day, today)}</h2>
              <Card className="overflow-hidden">
                <ul className="divide-y divide-line">{list.map((n) => item(n))}</ul>
              </Card>
            </section>
          ))
        )}
      </div>
    </div>
  );
}
