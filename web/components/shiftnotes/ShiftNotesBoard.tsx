"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight, NotebookPen } from "lucide-react";
import type { BranchDto, DaySummaryDto, NoteCategory, PositionDto, ShiftNoteDto, StaffDto } from "@/lib/types";
import { addDaysIso, formatDayLong, todayIso } from "@/lib/date";
import { Alert, Button, Card, CardHeader, EmptyState, IconButton, PageHeader, PeriodLabel, PeriodNav, useConfirm } from "@/components/ui";
import NoteForm from "@/components/notes/NoteForm";
import NoteItem from "@/components/notes/NoteItem";
import NoteTaskModal from "@/components/notes/NoteTaskModal";
import { useNoteActions } from "@/components/notes/useNoteActions";
import DaySummaryCard from "./DaySummaryCard";
import NotesTabs from "./NotesTabs";

// Günün defteri: solda notlar, sağda gün özeti ve hallolmayı bekleyen arıza/ürünler.
export default function ShiftNotesBoard({
  notes,
  openNotes,
  summary,
  subjects,
  branch,
  noteDate,
  userId,
  canDeleteAny,
  canOpenTask,
  staff,
  positions,
}: {
  notes: ShiftNoteDto[];
  openNotes: ShiftNoteDto[]; // önceki günlerden kalanlar; yalnız bugüne bakarken dolu
  summary: DaySummaryDto | null;
  subjects: Partial<Record<NoteCategory, string[]>>;
  branch: BranchDto;
  noteDate: string;
  userId: string;
  canDeleteAny: boolean;
  canOpenTask: boolean;
  staff: StaffDto[];
  positions: PositionDto[];
}) {
  const router = useRouter();
  const { confirm, confirmDialog } = useConfirm();
  const { busyId, error, setError, refresh, read, resolve, remove } = useNoteActions(branch.id);
  const [taskNote, setTaskNote] = useState<ShiftNoteDto | null>(null);
  const today = todayIso();
  const unread = notes.filter((n) => !n.readByMe);

  const goToDay = (iso: string) => router.push(iso === today ? "/shift-notes" : `/shift-notes?date=${iso}`);

  async function askDelete(note: ShiftNoteDto) {
    const ok = await confirm({
      title: "Notu sil",
      description: note.task ? "Not ekibin defterinden de kalkar. Açılan görev panoda durur." : "Not ekibin defterinden de kalkar.",
      confirmLabel: "Sil",
      tone: "danger",
    });
    if (ok) remove(note.id);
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
      onTask={canOpenTask ? () => setTaskNote(n) : undefined}
      onDelete={canDeleteAny || n.createdByUserId === userId ? () => askDelete(n) : undefined}
    />
  );

  return (
    <div>
      {confirmDialog}
      {taskNote && (
        <NoteTaskModal
          note={taskNote}
          staff={staff}
          positions={positions}
          onClose={() => setTaskNote(null)}
          onCreated={() => {
            setTaskNote(null);
            refresh();
          }}
        />
      )}
      <PageHeader title="Vardiya Defteri" description="Akşam olanı sabaha, sabah olanı akşama taşır." actions={<NotesTabs value="day" />}>
        <div className="flex flex-wrap items-center gap-2">
          <PeriodNav label="Gün">
            <IconButton type="button" label="Önceki gün" onClick={() => goToDay(addDaysIso(noteDate, -1))}>
              <ChevronLeft />
            </IconButton>
            <PeriodLabel className="min-w-36!">{formatDayLong(noteDate)}</PeriodLabel>
            <IconButton type="button" label="Sonraki gün" onClick={() => goToDay(addDaysIso(noteDate, 1))}>
              <ChevronRight />
            </IconButton>
          </PeriodNav>
          {noteDate !== today && (
            <Button type="button" variant="secondary" onClick={() => goToDay(today)}>Bugün</Button>
          )}
        </div>
      </PageHeader>

      {error && <Alert tone="danger" className="mb-4" onDismiss={() => setError(null)}>{error}</Alert>}

      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="space-y-6">
          <Card>
            <NoteForm
              branchId={branch.id}
              noteDate={noteDate === today ? null : noteDate}
              subjects={subjects}
              onSaved={(day) => (day === noteDate ? refresh() : goToDay(day))}
            />
          </Card>
          {notes.length === 0 ? (
            <EmptyState bordered icon={<NotebookPen />} title="Bu gün için not yok" description="Yazılan notlar burada görünür." />
          ) : (
            <Card className="overflow-hidden">
              {unread.length > 0 && (
                <div className="flex items-center justify-between gap-3 border-b border-line bg-subtle px-4 py-2.5 sm:px-5">
                  <p className="text-sm text-ink-soft">{unread.length} not okumadın</p>
                  <Button type="button" size="sm" loading={busyId === "read"} onClick={() => read(unread.map((n) => n.id))}>Okudum</Button>
                </div>
              )}
              <ul className="divide-y divide-line">{notes.map((n) => item(n))}</ul>
            </Card>
          )}
        </div>

        <div className="space-y-6">
          {summary && <DaySummaryCard summary={summary} isToday={noteDate === today} />}
          {openNotes.length > 0 && (
            <Card className="overflow-hidden">
              <CardHeader divider title="Bekleyenler" description="Önceki günlerden kalan arıza ve ürünler" />
              <ul className="divide-y divide-line">{openNotes.map((n) => item(n, true))}</ul>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
