"use client";

import { useState } from "react";
import type { AvailabilityDto, PositionDto, ShiftDto, StaffDto } from "@/lib/types";
import { ShiftStatus } from "@/lib/types";
import { createShift, ApiClientError } from "@/lib/api-client";
import { formatDayLong } from "@/lib/date";
import { describeUnavailability, unavailabilityFor } from "@/lib/availability";
import { Alert, Button, Field, Input, Modal, ModalBody, ModalFooter, Select } from "@/components/ui";

// Yeni vardiya modal'ı. Gün sütunundaki "+" ile açılır (dayIso önceden dolu).
// Pozisyon (zorunlu), saat aralığı, kişi (opsiyonel = açık vardiya). POST sonrası
// onCreated ile board'a eklenir; çakışma (400) modalda gösterilir.
export default function ShiftModal({
  dayIso,
  branchId,
  positions,
  staff,
  availabilities,
  onClose,
  onCreated,
}: {
  dayIso: string;
  branchId: string;
  positions: PositionDto[];
  staff: StaffDto[];
  availabilities: AvailabilityDto[];
  onClose: () => void;
  onCreated: (shift: ShiftDto, warnings: string[]) => void;
}) {
  const [positionId, setPositionId] = useState(positions[0]?.id ?? "");
  const [userId, setUserId] = useState(""); // "" = açık vardiya
  const [start, setStart] = useState("09:00");
  const [end, setEnd] = useState("17:00");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Yalnız seçilen pozisyondaki kişiler.
  const candidates = staff.filter((m) => m.positionId === positionId);
  const conflicts = userId ? unavailabilityFor(availabilities, userId, dayIso, start, end) : [];

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!positionId) { setError("Pozisyon seçin."); return; }
    if (end <= start) { setError("Bitiş, başlangıçtan sonra olmalı."); return; }

    const startTime = `${dayIso}T${start}:00Z`;
    const endTime = `${dayIso}T${end}:00Z`;
    setSaving(true);
    try {
      const { shiftId, warnings } = await createShift({
        branchId,
        positionId,
        userId: userId || null,
        startTime,
        endTime,
        notes: null,
      });
      const pos = positions.find((p) => p.id === positionId);
      const member = userId ? staff.find((s) => s.id === userId) : null;
      const newShift: ShiftDto = {
        id: shiftId,
        branchId,
        userId: userId || null,
        userFullName: member?.fullName ?? null,
        positionId,
        positionName: pos?.name ?? "",
        positionColor: pos?.colorCode ?? null,
        startTime,
        endTime,
        status: ShiftStatus.Draft,
        notes: null,
      };
      onCreated(newShift, warnings);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Oluşturulamadı.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal title="Yeni vardiya" description={formatDayLong(dayIso)} onClose={onClose} dismissible={!saving}>
      <form onSubmit={onSubmit}>
        <ModalBody>
          {error && <Alert tone="danger">{error}</Alert>}

          <Field label="Pozisyon" htmlFor="shift-position">
            <Select id="shift-position" value={positionId} onChange={(e) => { setPositionId(e.target.value); setUserId(""); }}>
              {positions.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </Select>
          </Field>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Başlangıç" htmlFor="shift-start">
              <Input id="shift-start" type="time" value={start} onChange={(e) => setStart(e.target.value)} />
            </Field>
            <Field label="Bitiş" htmlFor="shift-end">
              <Input id="shift-end" type="time" value={end} onChange={(e) => setEnd(e.target.value)} />
            </Field>
          </div>

          <Field
            label="Kişi"
            htmlFor="shift-user"
            hint={candidates.length === 0 ? "Bu pozisyonda kayıtlı kimse yok. Vardiyayı açık bırakabilirsin." : undefined}
          >
            <Select id="shift-user" value={userId} onChange={(e) => setUserId(e.target.value)}>
              <option value="">Açık vardiya (atama yok)</option>
              {candidates.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.fullName}
                  {unavailabilityFor(availabilities, m.id, dayIso, start, end).length ? " (bu saatte müsait değil)" : ""}
                </option>
              ))}
            </Select>
          </Field>

          {conflicts.length > 0 && (
            <Alert tone="warning" title="Bu saatte müsait değil">
              {conflicts.map((c) => (
                <span key={c.id} className="block">{describeUnavailability(c)}</span>
              ))}
            </Alert>
          )}
        </ModalBody>
        <ModalFooter>
          <Button type="button" variant="secondary" onClick={onClose} disabled={saving}>Vazgeç</Button>
          <Button type="submit" loading={saving}>Ekle</Button>
        </ModalFooter>
      </form>
    </Modal>
  );
}
