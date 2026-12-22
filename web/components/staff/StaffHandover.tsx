"use client";

import type { ShiftNoteDto } from "@/lib/types";
import { Alert, Button, ButtonLink, Card, CardHeader } from "@/components/ui";
import NoteItem from "@/components/notes/NoteItem";
import { useNoteActions } from "@/components/notes/useNoteActions";

const SHOWN = 4;

// Vardiyaya gelen kişinin karşısına çıkan devir: dün ve bugün yazılıp henüz okumadığı notlar.
// Zorunlu değildir, hiçbir işi durdurmaz; "Okudum" deyince kalkar.
export default function StaffHandover({ notes, branchId, userId }: { notes: ShiftNoteDto[]; branchId: string; userId: string }) {
  const { busyId, error, setError, read } = useNoteActions(branchId);
  if (notes.length === 0) return null;
  const shown = notes.slice(0, SHOWN);
  const rest = notes.length - shown.length;

  return (
    <Card className="overflow-hidden">
      <CardHeader divider title="Sana bırakılan notlar" />
      <ul className="divide-y divide-line">
        {shown.map((n) => <NoteItem key={n.id} note={n} userId={userId} showDay markNew={false} />)}
      </ul>
      <div className="space-y-2 border-t border-line p-4">
        {error && <Alert tone="danger" onDismiss={() => setError(null)}>{error}</Alert>}
        <Button type="button" size="lg" variant="secondary" fullWidth loading={busyId === "read"} onClick={() => read(shown.map((n) => n.id))}>
          Okudum
        </Button>
        {rest > 0 && <ButtonLink href="/today/notes" variant="ghost" size="lg" fullWidth>{rest} not daha var</ButtonLink>}
      </div>
    </Card>
  );
}
