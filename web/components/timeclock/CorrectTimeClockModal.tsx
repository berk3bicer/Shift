"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { BreakTypeDto, TimeClockDto } from "@/lib/types";
import { correctTimeClock, ApiClientError } from "@/lib/api-client";
import { startedBreaks } from "@/lib/clock-state";
import { formatTime } from "@/lib/date";
import { Alert, Button, Field, Input, Modal, ModalBody, ModalFooter, SegmentedControl, Textarea } from "@/components/ui";
import BreakEditor from "./BreakEditor";

// Saat düzeltme: değerler işletme duvar saatidir. ISO'nun Z'siz ilk 16 karakteri
// (yyyy-MM-ddTHH:mm) alan değeridir; saat dilimi dönüşümü yapılmaz.
const wall = (iso: string) => iso.slice(0, 16);

export default function CorrectTimeClockModal({ clock, trackBreaks, breakTypes, startOnBreaks = false, now, onClose }: {
  clock: TimeClockDto;
  trackBreaks: boolean;
  breakTypes: BreakTypeDto[];
  startOnBreaks?: boolean; // moladan dönüş satırından açıldı
  now: string; // duvar saati
  onClose: () => void;
}) {
  const router = useRouter();
  const hasBreaks = trackBreaks || startedBreaks(clock).length > 0;
  const [tab, setTab] = useState<"times" | "breaks">(startOnBreaks && hasBreaks ? "breaks" : "times");
  const [checkIn, setCheckIn] = useState(wall(clock.checkInTime));
  const [checkOut, setCheckOut] = useState(clock.checkOutTime ? wall(clock.checkOutTime) : "");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Unutulan çıkış: vardiya bittiyse bitiş saati tek dokunuşla alana yazılır, kaydetmek yine sende.
  const end = clock.scheduledEnd ? wall(clock.scheduledEnd) : null;
  const suggested = !clock.checkOutTime && end && end < now.slice(0, 16) && end > wall(clock.checkInTime) ? end : null;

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
      description={tab === "times"
        ? `${clock.userFullName ?? "Personel"} için giriş ve çıkış saatini düzelt. Orijinal saatler saklanır.`
        : `${clock.userFullName ?? "Personel"} için molaları düzelt. Her mola kendi düğmesiyle kaydolur.`}
      onClose={onClose}
      dismissible={!saving}
    >
      {hasBreaks && (
        <div className="px-5 pt-3 sm:px-6">
          <SegmentedControl<"times" | "breaks">
            label="Neyi düzelteceksin?"
            value={tab}
            onChange={setTab}
            options={[{ value: "times", label: "Giriş ve çıkış" }, { value: "breaks", label: "Molalar" }]}
          />
        </div>
      )}
      {tab === "breaks" ? (
        <ModalBody>
          <BreakEditor clock={clock} types={breakTypes} canAdd={trackBreaks} />
        </ModalBody>
      ) : (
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
          {suggested && checkOut !== suggested && (
            <Button type="button" size="sm" variant="secondary" onClick={() => setCheckOut(suggested)}>
              Vardiya bitişini yaz ({formatTime(suggested)})
            </Button>
          )}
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
      )}
    </Modal>
  );
}
