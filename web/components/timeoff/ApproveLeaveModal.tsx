"use client";

import { useEffect, useState, type FormEvent } from "react";
import { ApiClientError, approveTimeOff, fetchTimeOffPreview } from "@/lib/api-client";
import { dayDeltaDays, formatDayRange } from "@/lib/date";
import { formatNumber } from "@/lib/format";
import { leaveDecision } from "@/lib/month-end";
import type { TimeOffPreviewDto, TimeOffRequestDto } from "@/lib/types";
import { Alert, Button, Field, Input, Modal, ModalBody, ModalFooter, Skeleton } from "@/components/ui";

// Yıllık izin onayı: bakiyeden kaç gün düşüleceği görülür, gerekirse değiştirilir.
export default function ApproveLeaveModal({
  request,
  onClose,
  onApproved,
}: {
  request: TimeOffRequestDto;
  onClose: () => void;
  onApproved: (days: number | undefined) => void;
}) {
  const [preview, setPreview] = useState<TimeOffPreviewDto | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [typed, setTyped] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const start = request.startDate.slice(0, 10);
  const end = request.endDate.slice(0, 10);

  useEffect(() => {
    let stale = false;
    fetchTimeOffPreview({ userId: request.userId, startDate: start, endDate: end, type: request.type, exceptId: request.id })
      .then((p) => { if (!stale) setPreview(p); })
      .catch((e) => { if (!stale) setPreviewError(e instanceof ApiClientError ? e.message : "Gün sayısı hesaplanamadı."); });
    return () => { stale = true; };
  }, [request.id, request.userId, request.type, start, end]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (saving) return;
    // Yalnız değiştirildiyse gönderilir; yoksa gün sayısını sunucu hesaplar.
    let days: number | undefined;
    if (typed !== null && preview) {
      const value = Number(typed.replace(",", "."));
      if (!typed.trim() || !Number.isFinite(value)) return setError("Düşülecek günü yaz.");
      if (value !== preview.days) days = value;
    }
    setSaving(true);
    setError(null);
    try {
      await approveTimeOff(request.id, days);
      onApproved(days ?? preview?.days);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Karar işlenemedi.");
      setSaving(false);
    }
  }

  // Gün sayısı değiştirilince kalan da yazılana göre söylenir.
  const shown = (p: TimeOffPreviewDto): TimeOffPreviewDto => {
    const value = typed === null ? NaN : Number(typed.replace(",", "."));
    if (!(value > 0)) return p;
    return { ...p, days: value, remainingAfter: p.remainingAfter === null ? null : p.remainingAfter + p.days - value };
  };
  const calendar = dayDeltaDays(start, end) + 1;
  return (
    <Modal
      size="sm"
      title="Yıllık izni onayla"
      description={`${request.userFullName ?? "Personel"}, ${formatDayRange(start, end)} (takvimde ${calendar} gün).`}
      onClose={onClose}
      dismissible={!saving}
    >
      <form onSubmit={submit} noValidate>
        <ModalBody>
          {error && <Alert tone="danger">{error}</Alert>}
          {previewError && <Alert tone="warning">{previewError}</Alert>}
          {!preview && !previewError && <Skeleton className="h-9 w-full" />}
          {preview && (
            <>
              <Field
                label="Düşülecek gün"
                htmlFor="approve-days"
                hint={preview.days < calendar ? `${formatNumber(calendar - preview.days)} gün hafta tatili ya da resmî tatil olarak sayılmadı.` : "Yarım gün de yazabilirsin."}
              >
                <Input id="approve-days" type="number" inputMode="decimal" min={0.5} step={0.5} max={calendar} className="tabular-nums" value={typed ?? String(preview.days)} onChange={(e) => setTyped(e.target.value)} />
              </Field>
              <p className="text-[13px] text-muted">{leaveDecision(shown(preview)).text}</p>
            </>
          )}
        </ModalBody>
        <ModalFooter>
          <Button type="button" variant="secondary" onClick={onClose} disabled={saving}>Vazgeç</Button>
          <Button type="submit" variant="success" loading={saving} disabled={!preview && !previewError}>Onayla</Button>
        </ModalFooter>
      </form>
    </Modal>
  );
}
