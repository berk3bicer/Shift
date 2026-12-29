"use client";

import { useEffect, useState, type FormEvent } from "react";
import { ApiClientError, fetchTimeOffPreview, recordTimeOff } from "@/lib/api-client";
import { todayIso } from "@/lib/date";
import { leaveDecision } from "@/lib/month-end";
import { TIME_OFF_TYPE } from "@/lib/status";
import { TimeOffType, type TimeOffPreviewDto } from "@/lib/types";
import { Alert, Button, Field, Input, Modal, ModalBody, ModalFooter, Select, Textarea } from "@/components/ui";
import { usePilot } from "@/components/shell/PilotContext";

// Yönetici ekipten biri için izin yazar (doğrudan onaylı).
export default function RecordLeaveModal({
  people,
  onClose,
  onSaved,
}: {
  people: { id: string; name: string }[];
  onClose: () => void;
  onSaved: (name: string) => void;
}) {
  const pilot = usePilot();
  const [userId, setUserId] = useState("");
  const [type, setType] = useState<number>(TimeOffType.Annual);
  const [startDate, setStart] = useState(todayIso());
  const [endDate, setEnd] = useState(todayIso());
  const [typed, setTyped] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [preview, setPreview] = useState<{ key: string; data?: TimeOffPreviewDto; error?: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const key = `${userId}|${type}|${startDate}|${endDate}`;
  const ready = !!userId && !!startDate && !!endDate && endDate >= startDate;
  const current = preview?.key === key ? preview : null;
  const annual = type === TimeOffType.Annual;

  useEffect(() => {
    if (!ready) return;
    let stale = false;
    fetchTimeOffPreview({ userId, startDate, endDate, type })
      .then((data) => ({ key, data }))
      .catch((e) => ({ key, error: e instanceof ApiClientError ? e.message : "Gün sayısı hesaplanamadı." }))
      .then((result) => { if (!stale) setPreview(result); });
    return () => { stale = true; };
  }, [key, ready, userId, startDate, endDate, type]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (saving) return;
    if (!userId) return setError("Kişiyi seç.");
    if (!startDate || !endDate) return setError("Başlangıç ve bitiş tarihini seç.");
    if (endDate < startDate) return setError("Bitiş tarihi başlangıç tarihinden önce olamaz.");
    let days: number | undefined;
    if (annual && typed !== null && typed.trim()) {
      const value = Number(typed.replace(",", "."));
      if (!Number.isFinite(value)) return setError("Düşülecek günü yaz.");
      if (value !== current?.data?.days) days = value;
    }
    setSaving(true);
    setError(null);
    try {
      await recordTimeOff({ userId, startDate, endDate, type, days, note: note.trim() || null });
      onSaved(people.find((p) => p.id === userId)?.name ?? "");
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "İzin işlenemedi.");
      setSaving(false);
    }
  }

  const change = (set: (v: string) => void) => (e: { target: { value: string } }) => { set(e.target.value); setTyped(null); };

  return (
    <Modal title="İzin işle" description="Yazdığın izin onaylanmış sayılır, kişiye bildirim gider." onClose={onClose} dismissible={!saving}>
      <form onSubmit={submit} noValidate>
        <ModalBody>
          {error && <Alert tone="danger">{error}</Alert>}
          <Field label="Kişi" htmlFor="record-user">
            <Select id="record-user" value={userId} onChange={change(setUserId)}>
              <option value="">Kişi seç</option>
              {people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </Select>
          </Field>
          <Field label="İzin türü" htmlFor="record-type">
            <Select id="record-type" value={type} onChange={(e) => { setType(Number(e.target.value)); setTyped(null); }}>
              {Object.entries(TIME_OFF_TYPE).filter(([v]) => !pilot || Number(v) !== TimeOffType.Sick).map(([v, label]) => <option key={v} value={v}>{label}</option>)}
            </Select>
          </Field>
          <div className="grid grid-cols-2 gap-3 max-[359px]:grid-cols-1">
            <Field label="Başlangıç" htmlFor="record-start">
              <Input id="record-start" type="date" value={startDate} onChange={change(setStart)} />
            </Field>
            <Field label="Bitiş" htmlFor="record-end">
              <Input id="record-end" type="date" min={startDate} value={endDate} onChange={change(setEnd)} />
            </Field>
          </div>
          {current?.error && <Alert tone="warning">{current.error}</Alert>}
          {annual && current?.data && (
            <Field label="Düşülecek gün" htmlFor="record-days" hint={typed === null ? leaveDecision(current.data).text : "Yarım gün de yazabilirsin."}>
              <Input id="record-days" type="number" inputMode="decimal" min={0.5} step={0.5} className="tabular-nums" value={typed ?? String(current.data.days)} onChange={(e) => setTyped(e.target.value)} />
            </Field>
          )}
          <Field label="Not" htmlFor="record-note" optional hint={type === TimeOffType.Sick ? "Hastalığın ne olduğunu yazmana gerek yok." : undefined}>
            <Textarea id="record-note" rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
        </ModalBody>
        <ModalFooter>
          <Button type="button" variant="secondary" onClick={onClose} disabled={saving}>Vazgeç</Button>
          <Button type="submit" loading={saving}>İzni işle</Button>
        </ModalFooter>
      </form>
    </Modal>
  );
}
