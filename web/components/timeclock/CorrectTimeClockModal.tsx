"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { TimeClockDto } from "@/lib/types";
import { correctTimeClock, ApiClientError } from "@/lib/api-client";
import { Alert, Button, Field, Input, Modal, ModalBody, ModalFooter, Textarea } from "@/components/ui";

// Saat düzeltme: değerler işletme duvar saatidir. ISO'nun Z'siz ilk 16 karakteri
// (yyyy-MM-ddTHH:mm) alan değeridir; saat dilimi dönüşümü yapılmaz.
const wall = (iso: string) => iso.slice(0, 16);

export default function CorrectTimeClockModal({ clock, onClose }: { clock: TimeClockDto; onClose: () => void }) {
  const router = useRouter();
  const [checkIn, setCheckIn] = useState(wall(clock.checkInTime));
  const [checkOut, setCheckOut] = useState(clock.checkOutTime ? wall(clock.checkOutTime) : "");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!checkIn) {
      setError("Giriş saatini seç.");
      return;
    }
    if (!note.trim()) {
      setError("Düzeltme nedenini yaz.");
      return;
    }
    setError(null);
    setSaving(true);
    try {
      await correctTimeClock(clock.id, {
        checkInTime: `${checkIn}:00`,
        checkOutTime: checkOut ? `${checkOut}:00` : null,
        note: note.trim(),
      });
      router.refresh();
      onClose();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Düzeltme kaydedilemedi.");
      setSaving(false);
    }
  }

  return (
    <Modal
      title="Saati düzelt"
      description={`${clock.userFullName ?? "Personel"} için giriş ve çıkış saatini düzelt. Orijinal saatler saklanır.`}
      onClose={onClose}
      dismissible={!saving}
    >
      <form onSubmit={handleSubmit}>
        <ModalBody>
          {error && <Alert tone="danger" onDismiss={() => setError(null)}>{error}</Alert>}
          <Field label="Giriş saati" htmlFor="correct-in">
            <Input id="correct-in" type="datetime-local" value={checkIn} onChange={(e) => setCheckIn(e.target.value)} required data-autofocus />
          </Field>
          <Field
            label="Çıkış saati"
            htmlFor="correct-out"
            optional
            hint="Boş bırakırsan kayıt açık kalır. Unutulan çıkışı girmek için doldur."
          >
            <Input id="correct-out" type="datetime-local" value={checkOut} onChange={(e) => setCheckOut(e.target.value)} />
          </Field>
          <Field label="Neden" htmlFor="correct-note">
            <Textarea
              id="correct-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={300}
              placeholder="Örn. çıkışı okutmayı unuttu"
              required
            />
          </Field>
        </ModalBody>
        <ModalFooter>
          <Button type="button" variant="secondary" onClick={onClose} disabled={saving}>
            Vazgeç
          </Button>
          <Button type="submit" loading={saving}>
            Kaydet
          </Button>
        </ModalFooter>
      </form>
    </Modal>
  );
}
