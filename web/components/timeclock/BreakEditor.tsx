"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { addClockBreak, ApiClientError, deleteClockBreak, updateClockBreak } from "@/lib/api-client";
import { breakLine, startedBreaks } from "@/lib/clock-state";
import { formatTime } from "@/lib/date";
import { Alert, Badge, Button, Checkbox, Field, IconButton, Input, Select, Textarea } from "@/components/ui";
import type { BreakTypeDto, ClockBreakDto, TimeClockDto } from "@/lib/types";

const wall = (iso: string) => iso.slice(0, 16);

type Edit = { kind: "save"; rest: ClockBreakDto | null } | { kind: "delete"; rest: ClockBreakDto };

// "Saati düzelt" penceresinin mola yarısı. Her işlem kendi düğmesiyle kaydolur.
export default function BreakEditor({ clock, types, canAdd }: { clock: TimeClockDto; types: BreakTypeDto[]; canAdd: boolean }) {
  const [edit, setEdit] = useState<Edit | null>(null);
  const breaks = startedBreaks(clock);

  if (edit) return <BreakForm key={`${edit.kind}-${edit.rest?.id}`} clock={clock} types={types} edit={edit} onDone={() => setEdit(null)} />;
  return (
    <div className="space-y-3">
      {breaks.length === 0 ? (
        <p className="text-sm text-muted">Bu kayıtta mola yok.</p>
      ) : (
        <ul className="divide-y divide-line">
          {breaks.map((b) => (
            <li key={b.id} className="flex items-center justify-between gap-2 py-2">
              <div className="min-w-0">
                <p className="text-sm tabular-nums text-ink">{breakLine(b, !clock.checkOutTime)}</p>
                {b.endPending && <Badge tone="warning">Dönüş onay bekliyor</Badge>}
                {b.corrected && <p className="text-xs text-muted wrap-anywhere">{b.correctionNote}</p>}
              </div>
              <div className="flex shrink-0">
                <IconButton type="button" label={`Molayı düzelt: ${formatTime(b.startTime!)}`} onClick={() => setEdit({ kind: "save", rest: b })}>
                  <Pencil />
                </IconButton>
                <IconButton type="button" label={`Molayı sil: ${formatTime(b.startTime!)}`} onClick={() => setEdit({ kind: "delete", rest: b })}>
                  <Trash2 />
                </IconButton>
              </div>
            </li>
          ))}
        </ul>
      )}
      {canAdd && (
        <Button type="button" variant="secondary" leftIcon={<Plus />} onClick={() => setEdit({ kind: "save", rest: null })}>
          Mola ekle
        </Button>
      )}
    </div>
  );
}

function BreakForm({ clock, types, edit, onDone }: { clock: TimeClockDto; types: BreakTypeDto[]; edit: Edit; onDone: () => void }) {
  const router = useRouter();
  const { rest } = edit;
  const [start, setStart] = useState(wall(rest?.startTime ?? clock.checkInTime));
  const [end, setEnd] = useState(rest?.endTime ? wall(rest.endTime) : "");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const open = !clock.checkOutTime; // bitiş yalnız kişi içerideyken boş kalır
  // Boş tür: düzeltirken eskisi kalır, eklerken (birden çok tür varsa) seçilmeli.
  const kept = rest && !types.some((t) => t.id === rest.typeId);
  const [typeId, setTypeId] = useState(rest ? (kept ? "" : rest.typeId!) : types.length === 1 ? types[0].id : "");
  const [deduct, setDeduct] = useState<boolean | undefined>(undefined); // dokunulmadıysa gönderilmez
  const changed = typeId !== "" && typeId !== rest?.typeId;
  const rule = changed ? types.find((t) => t.id === typeId)?.deduction : rest?.deduction;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (saving) return;
    if (!note.trim()) return setError("Nedenini yaz.");
    setError(null);
    setSaving(true);
    try {
      const input = {
        startTime: `${start}:00`, endTime: end ? `${end}:00` : null, note: note.trim(),
        breakTypeId: changed ? typeId : undefined, deduct,
      };
      if (edit.kind === "delete") await deleteClockBreak(edit.rest.id, note.trim());
      else if (rest) await updateClockBreak(rest.id, input);
      else await addClockBreak(clock.id, input);
      router.refresh();
      onDone();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Mola kaydedilemedi.");
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {error && <Alert tone="danger" onDismiss={() => setError(null)}>{error}</Alert>}
      {edit.kind === "delete" ? (
        <p className="text-sm text-ink">{breakLine(edit.rest, open)} silinecek. Kişiye bildirim gider.</p>
      ) : (
        <>
        <Field label="Mola türü" htmlFor="break-type">
          <Select id="break-type" value={typeId} onChange={(e) => { setTypeId(e.target.value); setDeduct(undefined); }} required={!rest}>
            {rest ? (kept && <option value="">{rest.typeName} (aynı kalsın)</option>) : <option value="" disabled>Tür seç</option>}
            {types.map((t) => <option key={t.id} value={t.id}>{t.name}, {t.minutes} dk</option>)}
          </Select>
        </Field>
        <div>
          <label className="flex min-h-10 cursor-pointer items-center gap-2.5 text-sm text-ink desk:min-h-8">
            <Checkbox checked={deduct ?? !!rule} onChange={(e) => setDeduct(e.target.checked === !!rule ? undefined : e.target.checked)} />
            Çalışma saatinden düşülsün
          </label>
          {rule === 2 && deduct === undefined && <p className="pl-7 text-xs text-muted">Yalnız süreyi aşan kısım düşer.</p>}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Mola başlangıcı" htmlFor="break-start">
            <Input id="break-start" type="datetime-local" value={start} onChange={(e) => setStart(e.target.value)} required />
          </Field>
          <Field label="Mola bitişi" htmlFor="break-end" optional={open}>
            <Input id="break-end" type="datetime-local" value={end} onChange={(e) => setEnd(e.target.value)} required={!open} />
          </Field>
        </div>
        </>
      )}
      <Field label="Neden" htmlFor="break-note">
        <Textarea id="break-note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} placeholder="Örn. dönüşü yazmayı unuttu" required />
      </Field>
      <div className="flex flex-wrap justify-end gap-2 max-sm:*:flex-1">
        <Button type="button" variant="secondary" onClick={onDone} disabled={saving}>
          Vazgeç
        </Button>
        <Button type="submit" variant={edit.kind === "delete" ? "danger" : "primary"} loading={saving}>
          {edit.kind === "delete" ? "Molayı sil" : "Molayı kaydet"}
        </Button>
      </div>
    </form>
  );
}
