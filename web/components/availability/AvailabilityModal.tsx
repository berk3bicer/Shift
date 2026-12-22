"use client";

import { useState } from "react";
import { AvailabilityStatus, type StaffDto, type AvailabilityDto } from "@/lib/types";
import { DAY_LABELS, WEEK } from "@/lib/availability";
import { createAvailability, ApiClientError } from "@/lib/api-client";
import { Alert, Button, Field, Input, Modal, ModalBody, ModalFooter, Select } from "@/components/ui";

export default function AvailabilityModal({
  staff,
  onClose,
  onCreated,
}: {
  staff: StaffDto[];
  onClose: () => void;
  onCreated: (av: AvailabilityDto) => void;
}) {
  const [userId, setUserId] = useState(staff[0]?.id ?? "");
  const [dayOfWeek, setDayOfWeek] = useState<number>(1); // Default to Monday
  const [startTime, setStartTime] = useState("09:00");
  const [endTime, setEndTime] = useState("17:00");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!userId) { setError("Personel seç."); return; }
    if (endTime <= startTime) { setError("Bitiş saati başlangıçtan sonra olmalı."); return; }

    setSaving(true);
    try {
      const { id } = await createAvailability({
        userId,
        dayOfWeek,
        startTime,
        endTime,
        reason: reason.trim() || null,
      });

      const member = staff.find((s) => s.id === userId);
      const newAvail: AvailabilityDto = {
        id,
        userId,
        userFullName: member?.fullName ?? null,
        dayOfWeek,
        startTime,
        endTime,
        reason: reason.trim() || null,
        status: AvailabilityStatus.Approved, // yöneticinin girdiği doğrudan yazılır
      };

      onCreated(newAvail);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Kaydedilemedi.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      title="Müsaitlik ekle"
      description="Personelin düzenli olarak çalışamayacağı saatleri gir."
      onClose={onClose}
      dismissible={!saving}
    >
      <form onSubmit={onSubmit}>
        <ModalBody>
          {error && <Alert tone="danger">{error}</Alert>}

          <Field label="Personel" htmlFor="av-user">
            <Select id="av-user" value={userId} onChange={(e) => setUserId(e.target.value)}>
              {staff.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.fullName}
                </option>
              ))}
            </Select>
          </Field>

          <Field label="Haftanın günü" htmlFor="av-day">
            <Select id="av-day" value={dayOfWeek} onChange={(e) => setDayOfWeek(Number(e.target.value))}>
              {WEEK.map((d) => (
                <option key={d} value={d}>{DAY_LABELS[d]}</option>
              ))}
            </Select>
          </Field>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Başlangıç" htmlFor="av-start">
              <Input id="av-start" type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} />
            </Field>
            <Field label="Bitiş" htmlFor="av-end">
              <Input id="av-end" type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} />
            </Field>
          </div>

          <Field label="Sebep" htmlFor="av-reason" optional>
            <Input
              id="av-reason"
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Örn: Okul, kurs, başka iş"
            />
          </Field>
        </ModalBody>
        <ModalFooter>
          <Button type="button" variant="secondary" onClick={onClose} disabled={saving}>Vazgeç</Button>
          <Button type="submit" loading={saving}>Kaydet</Button>
        </ModalFooter>
      </form>
    </Modal>
  );
}
