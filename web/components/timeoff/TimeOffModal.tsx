"use client";

import { useState } from "react";
import type { TimeOffRequestDto } from "@/lib/types";
import { TimeOffType, TimeOffStatus } from "@/lib/types";
import { todayIso } from "@/lib/date";
import { createTimeOffRequest, ApiClientError } from "@/lib/api-client";
import { Alert, Avatar, Button, Field, Input, Modal, ModalBody, ModalFooter, Select, Textarea } from "@/components/ui";
import { usePilot } from "@/components/shell/PilotContext";

// Personel SEÇİCİ YOK — bilinçli. Backend izin talebini HER ZAMAN login olan kullanıcı
// adına kaydeder (token'dan; gövdedeki userId yok sayılır). Seçici olsaydı "Ayşe için
// izin" seçilse bile kayıt login kullanıcıya düşer → F5'te yanlış isim (eski bug). Bu
// yüzden talep sahibi = oturum sahibi olarak sabit gösterilir. Yönetici adına oluşturma
// backend'de desteklenmiyor (GAP #timeoff-create-for-staff).
export default function TimeOffModal({
  currentUserId,
  currentUserName,
  onClose,
  onCreated,
}: {
  currentUserId: string;
  currentUserName: string | null;
  onClose: () => void;
  onCreated: (req: TimeOffRequestDto) => void;
}) {
  const pilot = usePilot();
  const [startDate, setStartDate] = useState(todayIso());
  const [endDate, setEndDate] = useState(todayIso());
  const [type, setType] = useState<number>(TimeOffType.Annual);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (endDate < startDate) { setError("Bitiş tarihi başlangıç tarihinden önce olamaz."); return; }

    setSaving(true);
    try {
      const { id } = await createTimeOffRequest({
        userId: currentUserId,
        startDate,
        endDate,
        type,
        note: note.trim() || null,
      });

      // Optimistic görünüm backend gerçeğiyle tutarlı: kayıt login kullanıcı adına
      // düşer, o yüzden isim de oturum sahibinin adı (F5 sonrası da aynısı gelir).
      const newReq: TimeOffRequestDto = {
        id,
        userId: currentUserId,
        userFullName: currentUserName,
        startDate,
        endDate,
        type,
        status: TimeOffStatus.Pending, // Yeni talepler her zaman Pending'dir
        reason: note.trim() || null,
        decisionNote: null,
        decidedByUserId: null,
        decidedByUserFullName: null,
      };

      onCreated(newReq);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Talep kaydedilemedi.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      title="İzin talebi oluştur"
      description="Kendi adına yeni bir izin talebi oluştur."
      onClose={onClose}
      dismissible={!saving}
    >
      <form onSubmit={onSubmit}>
        <ModalBody>
          {error && <Alert tone="danger">{error}</Alert>}

          <Field label="Talep sahibi" hint="İzin talebi kendi adına oluşturulur.">
            <div className="flex h-9 items-center gap-2 rounded-lg border border-line bg-subtle px-3 text-sm text-ink">
              <Avatar name={currentUserName} size="xs" />
              <span className="font-medium">{currentUserName ?? "Sen"}</span>
            </div>
          </Field>

          <Field label="İzin türü" htmlFor="timeoff-type">
            <Select id="timeoff-type" value={type} onChange={(e) => setType(Number(e.target.value))}>
              <option value={TimeOffType.Annual}>Yıllık izin</option>
              <option value={TimeOffType.Unpaid}>Ücretsiz izin</option>
              {!pilot && <option value={TimeOffType.Sick}>Hastalık izni</option>}
              <option value={TimeOffType.Excuse}>Mazeret izni</option>
            </Select>
          </Field>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Başlangıç" htmlFor="timeoff-start">
              <Input id="timeoff-start" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
            </Field>
            <Field label="Bitiş" htmlFor="timeoff-end">
              <Input id="timeoff-end" type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
            </Field>
          </div>

          <Field label="Not" htmlFor="timeoff-note" optional hint={type === TimeOffType.Sick ? "Hastalığının ne olduğunu yazmana gerek yok." : undefined}>
            <Textarea
              id="timeoff-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              rows={2}
              placeholder="Örn: Taşınıyorum"
            />
          </Field>
        </ModalBody>
        <ModalFooter>
          <Button type="button" variant="secondary" onClick={onClose} disabled={saving}>
            Vazgeç
          </Button>
          <Button type="submit" loading={saving}>
            Talep oluştur
          </Button>
        </ModalFooter>
      </form>
    </Modal>
  );
}
