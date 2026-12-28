"use client";

import { useState, type FormEvent } from "react";
import { ApiClientError, saveLeaveSetup } from "@/lib/api-client";
import { addDaysIso, todayIso } from "@/lib/date";
import { Alert, Button, Checkbox, Field, Input, Modal, ModalBody, ModalFooter, Select } from "@/components/ui";
import type { LeaveBalanceDto } from "@/lib/types";

const REST_DAYS = [[1, "Pazartesi"], [2, "Salı"], [3, "Çarşamba"], [4, "Perşembe"], [5, "Cuma"], [6, "Cumartesi"], [0, "Pazar"]] as const;

// İzin bakiyesinin kurulumu: işe giriş, hafta tatili ve (bir yılı dolmuşsa) bugünkü kalan gün.
export default function LeaveSetupModal({
  person,
  onClose,
  onSaved,
}: {
  person: LeaveBalanceDto;
  onClose: () => void;
  onSaved: () => void;
}) {
  const today = todayIso();
  const [start, setStart] = useState(person.employmentStartDate ?? "");
  const [rest, setRest] = useState(person.weeklyRestDay === null ? "" : String(person.weeklyRestDay));
  const [twenty, setTwenty] = useState(person.leaveMinimumTwenty);
  const [rewrite, setRewrite] = useState(!person.hasOpening);
  const [opening, setOpening] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Bir yılını doldurmuş mu: geçmişte kullandığı izin bilinmediği için kalan gün sorulur.
  const year = start && `${Number(start.slice(0, 4)) + 1}${start.slice(4)}` < today;
  const askOpening = person.hasOpening || year;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (saving) return;
    if (!start) return setError("İşe giriş tarihini seç.");
    let openingDays: number | undefined;
    if (askOpening && rewrite && opening.trim()) {
      openingDays = Number(opening.replace(",", "."));
      if (!Number.isFinite(openingDays)) return setError("Kalan gün sayısını yaz.");
    }
    setSaving(true);
    setError(null);
    try {
      await saveLeaveSetup(person.userId, {
        employmentStartDate: start,
        leaveMinimumTwenty: twenty,
        weeklyRestDay: rest === "" ? null : Number(rest),
        ...(openingDays === undefined ? {} : { openingDays }),
      });
      onSaved();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Bilgiler kaydedilemedi.");
      setSaving(false);
    }
  }

  return (
    <Modal title="İzin bilgileri" description={person.fullName} onClose={onClose} dismissible={!saving}>
      <form onSubmit={submit} noValidate>
        <ModalBody>
          {error && <Alert tone="danger">{error}</Alert>}
          <Field label="İşe giriş" htmlFor="setup-start">
            <Input id="setup-start" type="date" min="1970-01-01" max={addDaysIso(today, 60)} value={start} onChange={(e) => setStart(e.target.value)} />
          </Field>
          <Field label="Hafta tatili" htmlFor="setup-rest" hint="İzin günleri sayılırken bu gün atlanır.">
            <Select id="setup-rest" value={rest} onChange={(e) => setRest(e.target.value)}>
              {REST_DAYS.map(([v, label]) => <option key={v} value={v}>{label}</option>)}
              <option value="">Değişken</option>
            </Select>
          </Field>
          <label className="flex items-start gap-3">
            <Checkbox className="mt-0.5" checked={twenty} onChange={(e) => setTwenty(e.target.checked)} />
            <span>
              <span className="block text-ink">18 yaş ve altı ya da 50 yaş ve üstü</span>
              <span className="block text-xs text-muted">Yıllık izni en az 20 gündür. Doğum tarihi tutulmaz.</span>
            </span>
          </label>
          {askOpening && (
            <>
              <Field
                label="Bugün itibarıyla kalan izin"
                htmlFor="setup-opening"
                hint={person.hasOpening && rewrite ? "Yazdığın sayı bakiyeyi bugünden yeniden başlatır." : undefined}
              >
                <Input
                  id="setup-opening"
                  inputMode="decimal"
                  autoComplete="off"
                  className="tabular-nums"
                  disabled={!rewrite}
                  value={rewrite ? opening : person.remaining === null ? "" : String(person.remaining).replace(".", ",")}
                  onChange={(e) => setOpening(e.target.value)}
                />
              </Field>
              {!rewrite && (
                <Button type="button" variant="secondary" size="sm" onClick={() => setRewrite(true)}>Kalan günü yeniden yaz</Button>
              )}
            </>
          )}
        </ModalBody>
        <ModalFooter>
          <Button type="button" variant="secondary" onClick={onClose} disabled={saving}>Vazgeç</Button>
          <Button type="submit" loading={saving}>Kaydet</Button>
        </ModalFooter>
      </form>
    </Modal>
  );
}
