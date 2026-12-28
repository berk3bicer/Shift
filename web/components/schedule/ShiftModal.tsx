"use client";

import { useState } from "react";
import type { AvailabilityDto, PositionDto, ShiftDto, StaffDto, TimeOffRequestDto } from "@/lib/types";
import { ShiftStatus } from "@/lib/types";
import { createShift, updateShift, ApiClientError } from "@/lib/api-client";
import { addDaysIso, formatDayLong, formatDayShort, formatWeekdayShort, formatTime, nowWallClock, shiftDay, weekDays } from "@/lib/date";
import { minBreakMinutes, shiftMinutes } from "@/lib/labor-rules";
import { hasLeft } from "@/lib/roles";
import { describeUnavailability, unavailabilityFor } from "@/lib/availability";
import { onLeave } from "@/lib/schedule-grid";
import { Alert, Button, Field, Input, Modal, ModalBody, ModalFooter, Select } from "@/components/ui";

// Vardiya ekleme ve düzenleme tek pencerede. Ekleme, tablodaki hücrenin kişisi ve günüyle açılır;
// düzenleme sürüklemenin klavye ve dokunma karşılığıdır (kişi, gün, saat, görev buradan da değişir).
// Çakışma (400) pencerede gösterilir, öbür kurallar yalnız uyarır.
export default function ShiftModal({
  shift,
  preset,
  lawNotes = [],
  weekStartIso,
  branchId,
  positions,
  staff,
  availabilities,
  timeOff,
  showBreakHint,
  onClose,
  onSaved,
  onFindCover,
  onDelete,
}: {
  shift?: ShiftDto; // doluysa düzenleme
  preset: { userId: string | null; dayIso: string; positionId?: string; start: string; end: string };
  lawNotes?: string[]; // vardiyanın kayıtlı halinde aşılan kanun sınırları
  weekStartIso: string;
  branchId: string;
  positions: PositionDto[];
  staff: StaffDto[];
  availabilities: AvailabilityDto[];
  timeOff: TimeOffRequestDto[];
  showBreakHint: boolean;
  onClose: () => void;
  onSaved: (shift: ShiftDto, warnings: string[]) => void;
  onFindCover?: () => void;
  onDelete?: () => void;
}) {
  const positionOf = (id: string | null) => staff.find((m) => m.id === id)?.positionId;
  const [userId, setUserId] = useState(shift ? shift.userId ?? "" : preset.userId ?? ""); // "" = açık vardiya
  const [positionId, setPositionId] = useState(shift?.positionId ?? preset.positionId ?? positionOf(preset.userId) ?? positions[0]?.id ?? "");
  const [dayIso, setDayIso] = useState(shift ? shiftDay(shift.startTime) : preset.dayIso);
  const [start, setStart] = useState(shift ? formatTime(shift.startTime) : preset.start);
  const [end, setEnd] = useState(shift ? formatTime(shift.endTime) : preset.end);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Kişiler görevine göre gruplu; seçilen görevdekiler üstte, başka görevden de seçilebilir.
  const pickable = staff.filter((m) => !hasLeft(m) || m.id === userId);
  const peopleIn = (id: string | null) => pickable.filter((m) => m.positionId === id);
  const ordered = [...positions].sort((a, b) => Number(b.id === positionId) - Number(a.id === positionId));
  const unknown = shift?.userId && !staff.some((m) => m.id === shift.userId) ? shift : null; // başka şubeden gelen

  const conflicts = userId ? unavailabilityFor(availabilities, userId, dayIso, start, end) : [];
  const leave = userId !== "" && onLeave(timeOff, userId, dayIso);

  // Bitiş başlangıçtan küçükse vardiya ertesi gün biter (gece vardiyası).
  const minutes = start && end ? shiftMinutes(start, end) : 0;
  const overnight = minutes > 0 && end < start;
  const breakMin = minBreakMinutes(minutes);
  // Kanun notu kayıtlı vardiyayı anlatır; kişi, gün ya da saat değişince geçersiz kalır.
  const unchanged = shift && userId === (shift.userId ?? "") && dayIso === shiftDay(shift.startTime) && start === formatTime(shift.startTime) && end === formatTime(shift.endTime);

  function pickPerson(id: string) {
    setUserId(id);
    const own = positionOf(id);
    if (own && !shift) setPositionId(own);
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!positionId) { setError("Görev seç."); return; }
    if (!minutes) { setError("Başlangıç ve bitiş saati farklı olmalı."); return; }

    const startTime = `${dayIso}T${start}:00Z`;
    const endTime = `${overnight ? addDaysIso(dayIso, 1) : dayIso}T${end}:00Z`;
    const next = { positionId, userId: userId || null, startTime, endTime };
    setSaving(true);
    try {
      const { shiftId, warnings } = shift
        ? { shiftId: shift.id, ...(await updateShift(shift, next)) }
        : await createShift({ branchId, ...next, notes: null });
      const pos = positions.find((p) => p.id === positionId);
      const handedOver = shift && shift.userId !== next.userId && shift.status !== ShiftStatus.Draft;
      onSaved(
        {
          id: shiftId,
          branchId,
          ...next,
          userFullName: userId ? staff.find((s) => s.id === userId)?.fullName ?? shift?.userFullName ?? null : null,
          positionName: pos?.name ?? shift?.positionName ?? "",
          positionColor: pos ? pos.colorCode : shift?.positionColor ?? null,
          status: handedOver ? ShiftStatus.Published : shift?.status ?? ShiftStatus.Draft,
          notes: shift?.notes ?? null,
          poolNote: shift && shift.userId === next.userId ? shift.poolNote : null,
        },
        warnings,
      );
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Kaydedilemedi. Tekrar dene.");
    } finally {
      setSaving(false);
    }
  }

  const option = (m: StaffDto) => (
    <option key={m.id} value={m.id}>
      {m.fullName}
      {onLeave(timeOff, m.id, dayIso) ? " (izinli)" : unavailabilityFor(availabilities, m.id, dayIso, start, end).length ? " (müsait değil)" : ""}
    </option>
  );

  return (
    <Modal
      title={shift ? "Vardiyayı düzenle" : "Yeni vardiya"}
      onClose={onClose}
      dismissible={!saving}
    >
      <form onSubmit={onSubmit}>
        <ModalBody>
          {error && <Alert tone="danger">{error}</Alert>}

          <Field label="Kişi" htmlFor="shift-user">
            <div className="flex gap-2">
              <Select id="shift-user" wrapperClassName="min-w-0 flex-1" value={userId} onChange={(e) => pickPerson(e.target.value)}>
                <option value="">Açık vardiya (atama yok)</option>
                {unknown && <option value={unknown.userId!}>{unknown.userFullName}</option>}
                {ordered.map((p) => {
                  const people = peopleIn(p.id);
                  return people.length > 0 && <optgroup key={p.id} label={p.name}>{people.map(option)}</optgroup>;
                })}
                {peopleIn(null).length > 0 && <optgroup label="Görevi seçilmemiş">{peopleIn(null).map(option)}</optgroup>}
              </Select>
              {onFindCover && shift && shift.endTime.slice(0, 16) > nowWallClock() && (
                <Button type="button" variant="secondary" onClick={onFindCover} disabled={saving}>
                  {shift.userId ? "Yerine bul" : "Kişi bul"}
                </Button>
              )}
            </div>
          </Field>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Gün" htmlFor="shift-day">
              <Select id="shift-day" value={dayIso} onChange={(e) => setDayIso(e.target.value)}>
                {weekDays(weekStartIso).map((d) => <option key={d.iso} value={d.iso}>{`${formatWeekdayShort(d.iso)} ${formatDayShort(d.iso)}`}</option>)}
              </Select>
            </Field>
            <Field label="Görev" htmlFor="shift-position">
              <Select id="shift-position" value={positionId} onChange={(e) => setPositionId(e.target.value)}>
                {shift && !positions.some((p) => p.id === shift.positionId) && <option value={shift.positionId}>{shift.positionName}</option>}
                {positions.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </Select>
            </Field>
            <Field label="Başlangıç" htmlFor="shift-start">
              <Input id="shift-start" type="time" value={start} onChange={(e) => setStart(e.target.value)} />
            </Field>
            <Field label="Bitiş" htmlFor="shift-end">
              <Input id="shift-end" type="time" value={end} onChange={(e) => setEnd(e.target.value)} />
            </Field>
          </div>
          {minutes > 0 && (overnight || showBreakHint) && (
            <p className="-mt-2 text-xs text-muted">
              {overnight && `Ertesi gün (${formatDayLong(addDaysIso(dayIso, 1))}) biter. `}
              {showBreakHint && `Önerilen mola: ${breakMin === 60 ? "1 saat" : `${breakMin} dakika`}.`}
            </p>
          )}

          {leave && <Alert tone="warning">Bu kişi o gün izinli. Yine de kaydedebilirsin.</Alert>}
          {conflicts.length > 0 && (
            <Alert tone="warning" title="Bu saatte müsait değil">
              {conflicts.map((c) => (
                <span key={c.id} className="block">{describeUnavailability(c)}</span>
              ))}
            </Alert>
          )}
          {unchanged && lawNotes.length > 0 && (
            <Alert title="Kanun sınırı">
              {lawNotes.map((note) => <span key={note} className="block">{note}</span>)}
            </Alert>
          )}
          {shift?.poolNote && userId === shift.userId && (
            <Alert title={`${shift.userFullName ?? "Personel"} ${shift.status === ShiftStatus.UpForGrabs ? "havuza bıraktı" : "havuza bırakmak istiyor"}`}>
              <span className="block whitespace-pre-line break-words">{shift.poolNote}</span>
            </Alert>
          )}
          {shift && (
            <p className="text-xs text-muted">
              {shift.status === ShiftStatus.Draft
                ? "Taslak. Ekip, haftayı yayınlayınca görür."
                : "Yayında. Değişikliği kaydedince ilgili kişilere bildirim gider."}
            </p>
          )}
        </ModalBody>
        <ModalFooter>
          {onDelete && (
            <Button type="button" variant="danger-soft" onClick={onDelete} disabled={saving} className="sm:mr-auto">Sil</Button>
          )}
          <Button type="button" variant="secondary" onClick={onClose} disabled={saving}>Vazgeç</Button>
          <Button type="submit" loading={saving}>{shift ? "Kaydet" : "Ekle"}</Button>
        </ModalFooter>
      </form>
    </Modal>
  );
}
