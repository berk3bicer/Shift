"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Clock } from "lucide-react";
import { addTimeClock, ApiClientError } from "@/lib/api-client";
import { cn } from "@/lib/cn";
import { formatDuration } from "@/lib/format";
import { Alert, Button, Field, Input, Modal, ModalBody, ModalFooter, Select, Textarea } from "@/components/ui";

// Hiç yazılmamış giriş: telefonu yoktu, internet kesikti. Saatler işletme duvar saatidir.
export default function AddTimeClockModal({
  branchId,
  people,
  today,
  initial,
  onClose,
}: {
  branchId: string;
  people: { id: string; fullName: string }[];
  today: string; // yyyy-MM-dd
  initial?: { userId: string; checkIn: string; checkOut: string }; // vardiyadan gelen satır
  onClose: () => void;
}) {
  const router = useRouter();
  const [userId, setUserId] = useState(initial?.userId ?? (people.length === 1 ? people[0].id : ""));
  const [checkIn, setCheckIn] = useState(initial?.checkIn ?? `${today}T09:00`);
  const [checkOut, setCheckOut] = useState(initial?.checkOut ?? "");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Kaydedince ne görüneceği: yanlış güne yazılmış çıkış burada belli olur.
  const minutes = checkIn && checkOut ? (Date.parse(checkOut) - Date.parse(checkIn)) / 60_000 : null;
  const wrong = minutes !== null && minutes <= 0;
  const fromShift = !!initial && userId === initial.userId && checkIn === initial.checkIn && checkOut === initial.checkOut;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const missing = !userId ? "Kişiyi seç." : !checkIn ? "Giriş saatini seç." : !note.trim() ? "Neden eklediğini yaz." : null;
    if (missing) {
      setError(missing);
      return;
    }
    setError(null);
    setSaving(true);
    try {
      await addTimeClock({
        userId,
        branchId,
        checkInTime: `${checkIn}:00`,
        checkOutTime: checkOut ? `${checkOut}:00` : null,
        note: note.trim(),
      });
      router.refresh();
      onClose();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Kayıt eklenemedi.");
      setSaving(false);
    }
  }

  return (
    <Modal
      title="Kayıt ekle"
      description="Girişini hiç yapamamış biri için. Puantajda elle eklendiği görünür, kişiye bildirim gider."
      onClose={onClose}
      dismissible={!saving}
      size="lg"
    >
      <form onSubmit={handleSubmit}>
        <ModalBody>
          {error && <Alert tone="danger" onDismiss={() => setError(null)}>{error}</Alert>}
          <Field label="Kişi" htmlFor="add-user">
            <Select id="add-user" value={userId} onChange={(e) => setUserId(e.target.value)} required data-autofocus>
              <option value="" disabled>Kişi seç</option>
              {people.map((p) => (
                <option key={p.id} value={p.id}>{p.fullName}</option>
              ))}
            </Select>
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Giriş saati" htmlFor="add-in">
              <Input id="add-in" type="datetime-local" value={checkIn} onChange={(e) => setCheckIn(e.target.value)} required />
            </Field>
            <Field label="Çıkış saati" htmlFor="add-out" optional>
              <Input id="add-out" type="datetime-local" value={checkOut} onChange={(e) => setCheckOut(e.target.value)} />
            </Field>
          </div>
          {checkIn && (
            <p className={cn("flex items-center gap-2.5 rounded-lg px-3.5 py-2.5 text-[13px]", wrong ? "bg-warning-soft text-warning-ink" : "bg-subtle text-ink-soft")}>
              <Clock aria-hidden="true" className="size-4 shrink-0" />
              <span>
                {minutes === null ? "Çıkış boş: kişi hâlâ içeride görünecek." : wrong ? "Çıkış, girişten önce görünüyor. Günü kontrol et." : (
                  <>Puantaja <strong className="font-semibold tabular-nums text-ink">{formatDuration(minutes)}</strong> olarak yazılacak.</>
                )}
              </span>
            </p>
          )}
          {fromShift && <p className="text-[13px] text-muted">Saatler vardiyadan geldi, kişiyle doğrula.</p>}
          <Field label="Neden" htmlFor="add-note">
            <Textarea id="add-note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} placeholder="Örn. telefonu bozuktu" required />
          </Field>
        </ModalBody>
        <ModalFooter>
          <Button type="button" variant="secondary" onClick={onClose} disabled={saving}>
            Vazgeç
          </Button>
          <Button type="submit" loading={saving}>
            Kaydı ekle
          </Button>
        </ModalFooter>
      </form>
    </Modal>
  );
}
