"use client";

import { useState } from "react";
import type { AvailabilityDto, CommonTimeDto, PositionDto, ShiftDto, StaffDto, TimeOffRequestDto } from "@/lib/types";
import { ShiftStatus } from "@/lib/types";
import { createShift, createShiftDays, updateShift, ApiClientError } from "@/lib/api-client";
import { addDaysIso, formatDayLong, formatDayShort, formatWeekdayShort, formatTime, nowWallClock, shiftDay, weekDays } from "@/lib/date";
import { minBreakMinutes, shiftMinutes } from "@/lib/labor-rules";
import { hasLeft, type LeavePerson } from "@/lib/roles";
import { describeUnavailability, unavailabilityFor } from "@/lib/availability";
import { clashingShift, newShiftDayNotes, onLeave } from "@/lib/schedule-grid";
import { commonTimes } from "@/lib/common-times";
import { cn } from "@/lib/cn";
import { Alert, Button, Field, Input, Modal, ModalBody, ModalFooter, SegmentedControl, Select } from "@/components/ui";
import { RecordLeaveForm, type RecordedLeave } from "@/components/timeoff/RecordLeaveModal";

export interface AddedDays {
  shifts: ShiftDto[];
  skippedDays: string[];
  warnings: string[];
}

// Vardiya ekleme ve düzenleme tek pencerede. Ekleme, tablodaki hücrenin kişisi ve günüyle açılır;
// düzenleme sürüklemenin klavye ve dokunma karşılığıdır (kişi, gün, saat, görev buradan da değişir).
// Çakışma (400) pencerede gösterilir, öbür kurallar yalnız uyarır.
// Eklerken birden çok gün seçilebilir; izin yetkisi olan aynı pencereden izin de işler.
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
  shifts,
  commonHistory,
  leavePeople,
  showBreakHint,
  onClose,
  onSaved,
  onSavedDays,
  onLeaveSaved,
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
  shifts: ShiftDto[]; // açık haftanın vardiyaları
  commonHistory: CommonTimeDto[];
  leavePeople: LeavePerson[]; // izin yetkisi yoksa boş
  showBreakHint: boolean;
  onClose: () => void;
  onSaved: (shift: ShiftDto, warnings: string[]) => void;
  onSavedDays: (added: AddedDays) => void;
  onLeaveSaved: (leave: RecordedLeave) => void;
  onFindCover?: () => void;
  onDelete?: () => void;
}) {
  const positionOf = (id: string | null) => staff.find((m) => m.id === id)?.positionId;
  const [userId, setUserId] = useState(shift ? shift.userId ?? "" : preset.userId ?? ""); // "" = açık vardiya
  const [positionId, setPositionId] = useState(shift?.positionId ?? preset.positionId ?? positionOf(preset.userId) ?? positions[0]?.id ?? "");
  const [dayIso, setDayIso] = useState(shift ? shiftDay(shift.startTime) : preset.dayIso); // düzenleme
  const [days, setDays] = useState([preset.dayIso]); // ekleme; sıralı
  const [tab, setTab] = useState<"shift" | "leave">("shift");
  const [start, setStart] = useState(shift ? formatTime(shift.startTime) : preset.start);
  const [end, setEnd] = useState(shift ? formatTime(shift.endTime) : preset.end);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Kişiler görevine göre gruplu; seçilen görevdekiler üstte, başka görevden de seçilebilir.
  const pickable = staff.filter((m) => !hasLeft(m) || m.id === userId);
  const peopleIn = (id: string | null) => pickable.filter((m) => m.positionId === id);
  const ordered = [...positions].sort((a, b) => Number(b.id === positionId) - Number(a.id === positionId));
  const unknown = shift?.userId && !staff.some((m) => m.id === shift.userId) ? shift : null; // başka şubeden gelen

  const picked = shift ? [dayIso] : days;
  const firstDay = picked[0] ?? preset.dayIso;
  const conflicts = shift && userId ? unavailabilityFor(availabilities, userId, dayIso, start, end) : [];
  const leave = shift !== undefined && userId !== "" && onLeave(timeOff, userId, dayIso);
  const dayNotes = shift ? [] : newShiftDayNotes({ userId, days, start, end, shifts, availabilities, timeOff });
  const addable = userId ? days.filter((d) => !clashingShift(shifts, userId, d, start, end)).length : days.length;
  const frequent = commonTimes(commonHistory, shifts, positionId);
  // Hücredeki kişi adına izin işlenemiyorsa sekme çıkmaz.
  const canLeave = !shift && leavePeople.length > 0 && (!preset.userId || leavePeople.some((p) => p.id === preset.userId));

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

  function toggleDay(iso: string) {
    setError(null);
    setDays((cur) => (cur.includes(iso) ? cur.filter((d) => d !== iso) : [...cur, iso].sort()));
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!picked.length) { setError("En az bir gün seç."); return; }
    if (!positionId) { setError("Pozisyon seç."); return; }
    if (!minutes) { setError("Başlangıç ve bitiş saati farklı olmalı."); return; }

    const times = (day: string) => ({ startTime: `${day}T${start}:00Z`, endTime: `${overnight ? addDaysIso(day, 1) : day}T${end}:00Z` });
    const who = userId || null;
    const pos = positions.find((p) => p.id === positionId);
    const handedOver = shift && shift.userId !== who && shift.status !== ShiftStatus.Draft;
    const saved = (id: string, day: string): ShiftDto => ({
      id,
      branchId,
      positionId,
      userId: who,
      ...times(day),
      userFullName: userId ? staff.find((s) => s.id === userId)?.fullName ?? shift?.userFullName ?? null : null,
      positionName: pos?.name ?? shift?.positionName ?? "",
      positionColor: pos ? pos.colorCode : shift?.positionColor ?? null,
      status: handedOver ? ShiftStatus.Published : shift?.status ?? ShiftStatus.Draft,
      notes: shift?.notes ?? null,
      poolNote: shift && shift.userId === who ? shift.poolNote : null,
    });
    setSaving(true);
    try {
      if (shift) {
        const { warnings } = await updateShift(shift, { positionId, userId: who, ...times(firstDay) });
        onSaved(saved(shift.id, firstDay), warnings);
      } else if (picked.length === 1) {
        const { shiftId, warnings } = await createShift({ branchId, positionId, userId: who, ...times(firstDay), notes: null });
        onSaved(saved(shiftId, firstDay), warnings);
      } else {
        const res = await createShiftDays({ branchId, positionId, userId: who, days: picked, start, end, notes: null });
        onSavedDays({ shifts: res.shifts.map((s) => saved(s.shiftId, s.day)), skippedDays: res.skippedDays, warnings: res.warnings });
      }
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Kaydedilemedi. Tekrar dene.");
    } finally {
      setSaving(false);
    }
  }

  const option = (m: StaffDto) => (
    <option key={m.id} value={m.id}>
      {m.fullName}
      {picked.some((d) => onLeave(timeOff, m.id, d)) ? " (izinli)" : picked.some((d) => unavailabilityFor(availabilities, m.id, d, start, end).length) ? " (müsait değil)" : ""}
    </option>
  );

  return (
    <Modal
      title={shift ? "Vardiyayı düzenle" : tab === "leave" ? "İzin işle" : "Yeni vardiya"}
      description={shift && `${formatDayLong(shift.startTime)}, ${shift.positionName}, ${shift.status === ShiftStatus.Draft ? "taslak" : shift.status === ShiftStatus.UpForGrabs ? "havuzda" : "yayında"}`}
      onClose={onClose}
      dismissible={!saving}
      // Uyarı çıkınca gün düğmeleri imlecin altından kaçmasın.
      className={shift ? undefined : "ui-modal-steady"}
    >
      {canLeave && (
        <div className="shrink-0 px-5 pt-3 sm:px-6">
          <SegmentedControl<"shift" | "leave">
            label="Ne ekliyorsun?"
            value={tab}
            onChange={(next) => { if (!saving) setTab(next); }}
            options={[{ value: "shift", label: "Vardiya" }, { value: "leave", label: "İzin" }]}
          />
        </div>
      )}
      {tab === "leave" ? (
        <RecordLeaveForm
          people={leavePeople}
          initial={{ userId: leavePeople.some((p) => p.id === userId) ? userId : "", startDate: firstDay, endDate: picked.at(-1) ?? firstDay }}
          saving={saving}
          onSaving={setSaving}
          onClose={onClose}
          onSaved={onLeaveSaved}
        />
      ) : (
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
                  {peopleIn(null).length > 0 && <optgroup label="Pozisyonu seçilmemiş">{peopleIn(null).map(option)}</optgroup>}
                </Select>
                {onFindCover && shift && shift.endTime.slice(0, 16) > nowWallClock() && (
                  <Button type="button" variant="secondary" onClick={onFindCover} disabled={saving}>
                    {shift.userId ? "Yerine bul" : "Kişi bul"}
                  </Button>
                )}
              </div>
            </Field>

            {!shift && (
              <div role="group" aria-labelledby="shift-days" className="space-y-1.5">
                <p id="shift-days" className="text-[13px] font-medium text-ink-soft">Günler</p>
                <div className="grid grid-cols-7 gap-1">
                  {weekDays(weekStartIso).map((d) => {
                    const on = days.includes(d.iso);
                    return (
                      <button
                        key={d.iso}
                        type="button"
                        aria-pressed={on}
                        aria-label={formatDayLong(d.iso)}
                        onClick={() => toggleDay(d.iso)}
                        className={cn(
                          "flex h-12 min-w-0 flex-col items-center justify-center rounded-lg border text-xs leading-4 transition-colors",
                          on ? "border-primary bg-primary text-on-primary" : "border-line-strong bg-surface text-muted hover:bg-subtle",
                        )}
                      >
                        <span>{formatWeekdayShort(d.iso)}</span>
                        <span className="text-sm font-medium tabular-nums">{Number(d.iso.slice(8, 10))}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              {shift && (
                <Field label="Gün" htmlFor="shift-day">
                  <Select id="shift-day" value={dayIso} onChange={(e) => setDayIso(e.target.value)}>
                    {weekDays(weekStartIso).map((d) => <option key={d.iso} value={d.iso}>{`${formatWeekdayShort(d.iso)} ${formatDayShort(d.iso)}`}</option>)}
                  </Select>
                </Field>
              )}
              <Field label="Pozisyon" htmlFor="shift-position" className={shift ? undefined : "col-span-2"}>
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
              {frequent.length > 0 && (
                <div role="group" aria-label="Sık kullanılan saatler" className="col-span-2 -mt-1 flex flex-wrap gap-2">
                  {frequent.map((t) => {
                    const on = t.start === start && t.end === end;
                    return (
                      <Button
                        key={`${t.start}-${t.end}`}
                        type="button"
                        size="sm"
                        variant={on ? "primary" : "secondary"}
                        aria-pressed={on}
                        className="tabular-nums"
                        onClick={() => { setStart(t.start); setEnd(t.end); }}
                      >
                        {`${t.start}–${t.end}`}
                      </Button>
                    );
                  })}
                </div>
              )}
            </div>
            {minutes > 0 && (overnight || showBreakHint) && (
              <p className="-mt-2 text-xs text-muted">
                {overnight && (picked.length > 1 ? "Ertesi gün biter. " : `Ertesi gün (${formatDayLong(addDaysIso(firstDay, 1))}) biter. `)}
                {showBreakHint && `Önerilen mola: ${breakMin === 60 ? "1 saat" : `${breakMin} dakika`}.`}
              </p>
            )}

            {dayNotes.length > 0 && (
              <Alert tone="warning">
                {dayNotes.map((note) => <span key={note} className="block">{note}</span>)}
              </Alert>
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
                  ? "Ekip, haftayı yayınlayınca görür."
                  : "Değişikliği kaydedince ilgili kişilere bildirim gider."}
              </p>
            )}
          </ModalBody>
          <ModalFooter>
            {onDelete && (
              <Button type="button" variant="danger-soft" onClick={onDelete} disabled={saving} className="sm:mr-auto">Sil</Button>
            )}
            <Button type="button" variant="secondary" onClick={onClose} disabled={saving}>Vazgeç</Button>
            <Button type="submit" loading={saving}>{shift ? (shift.status === ShiftStatus.Draft ? "Taslağı kaydet" : "Değişikliği kaydet") : addable > 1 ? `${addable} taslak ekle` : "Taslak ekle"}</Button>
          </ModalFooter>
        </form>
      )}
    </Modal>
  );
}
