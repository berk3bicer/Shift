"use client";

import { useState } from "react";
import { ChevronDown, Scale } from "lucide-react";
import type { ScheduleIssueDto } from "@/lib/types";
import { ApiClientError } from "@/lib/api-client";
import { LABOR_RULE_LABEL, issueKey, needsReason } from "@/lib/labor-rules";
import { cn } from "@/lib/cn";
import { Alert, Badge, Button, Card, Field, Modal, ModalBody, ModalFooter, Textarea } from "@/components/ui";

// Çizelgenin kanun denetimi. Kapalıyken tek satır; açılınca kişi, kural ve gerekçe.
// Varsayılan modda yalnız bilgi verir. Gerekçe, işletme sıkı denetimi seçtiyse istenir.
export default function CompliancePanel({
  issues,
  onWriteReason,
}: {
  issues: ScheduleIssueDto[];
  onWriteReason: (issue: ScheduleIssueDto) => void;
}) {
  const [open, setOpen] = useState(false);
  if (issues.length === 0) return null;

  const waiting = issues.filter(needsReason).length;
  const limits = issues.filter((i) => i.isLimit).length;
  const strict = issues.some((i) => i.needsReason);
  const info = issues.length - limits;
  const summary = [
    waiting > 0
      ? `${waiting} uyarı gerekçe bekliyor`
      : strict
        ? "Bütün uyarıların gerekçesi yazıldı"
        : limits > 0
          ? `${limits} yerde kanun sınırı aşılıyor`
          : null,
    info > 0 ? `${info} kişi fazla mesaiye giriyor` : null,
  ].filter(Boolean).join(", ");

  return (
    <Card className="overflow-hidden">
      <button
        type="button"
        aria-expanded={open}
        aria-controls="kanun-denetimi"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center gap-3 px-5 py-3.5 text-left transition-colors hover:bg-subtle"
      >
        <span
          className={cn(
            "flex size-8 shrink-0 items-center justify-center rounded-lg [&_svg]:size-4",
            waiting > 0 ? "bg-warning-soft text-warning-ink" : "bg-subtle text-muted",
          )}
        >
          <Scale />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-heading text-ink">Kanun denetimi</span>
          <span className="block text-[13px] text-muted">{summary}</span>
        </span>
        <span className="hidden shrink-0 text-[13px] font-medium text-ink-soft sm:block">{open ? "Gizle" : "Göster"}</span>
        <ChevronDown aria-hidden="true" className={cn("size-4 shrink-0 text-muted transition-transform duration-150", open && "rotate-180")} />
      </button>

      {open && (
        <div id="kanun-denetimi" className="border-t border-line">
          <ul className="divide-y divide-line">
            {issues.map((i) => (
              <li key={issueKey(i)} className="flex flex-col gap-2 px-5 py-3.5 sm:flex-row sm:items-start sm:gap-4">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-medium text-ink">{i.userFullName}</span>
                    <Badge tone={!i.needsReason ? "neutral" : i.reason ? "success" : "warning"}>
                      {LABOR_RULE_LABEL[i.rule] ?? "Kural"}
                    </Badge>
                  </div>
                  <p className="mt-1 text-[13px] leading-5 text-muted">{i.message}</p>
                  {i.reason && (
                    <p className="mt-1 break-words text-[13px] leading-5 text-ink-soft">
                      Gerekçe: {i.reason}
                      {i.reasonBy && <span className="text-muted"> ({i.reasonBy})</span>}
                    </p>
                  )}
                </div>
                {i.needsReason && !i.reason && (
                  <Button type="button" variant="secondary" size="sm" className="self-start" onClick={() => onWriteReason(i)}>
                    Gerekçe yaz
                  </Button>
                )}
              </li>
            ))}
          </ul>
          <p className="border-t border-line px-5 py-3 text-xs text-muted">
            {!strict && "Bilgi amaçlıdır, yayınlamayı engellemez. "}
            4857 sayılı İş Kanunu sınırlarına göre plan üzerinden hesaplanır, hukuki görüş yerine geçmez. 18 yaşından
            küçüklere özel sınırlar denetlenmez. Küçük aşımların gizlenmesi ve hangi kurallara bakılacağı Ayarlar
            sayfasından seçilir.
          </p>
        </div>
      )}
    </Card>
  );
}

// Tek uyarı için de, yayınlama öncesi toplu gerekçe için de aynı pencere.
export function ReasonModal({
  issues,
  publishing = false,
  onClose,
  onSubmit,
}: {
  issues: ScheduleIssueDto[];
  publishing?: boolean;
  onClose: () => void;
  onSubmit: (reason: string) => Promise<void>;
}) {
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [missing, setMissing] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!reason.trim()) {
      setMissing(true);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSubmit(reason.trim());
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Kaydedilemedi. Tekrar dene.");
      setSaving(false);
    }
  }

  return (
    <Modal
      size="lg"
      icon={<Scale />}
      title={publishing ? "Yayınlamadan önce gerekçe yaz" : "Gerekçe yaz"}
      description={
        publishing
          ? `Bu planda kanun sınırını aşan ${issues.length} durum var. Yazdığın gerekçe hepsine işlenir.`
          : "Gerekçe adınla birlikte saklanır ve sonradan değiştirilemez."
      }
      onClose={onClose}
      dismissible={!saving}
    >
      <form onSubmit={submit}>
        <ModalBody>
          {error && <Alert tone="danger">{error}</Alert>}
          <ul className="max-h-56 divide-y divide-line overflow-y-auto rounded-lg border border-line">
            {issues.map((i) => (
              <li key={issueKey(i)} className="px-3.5 py-2.5">
                <p className="text-[13px] font-medium text-ink">{i.userFullName}</p>
                <p className="mt-0.5 text-[13px] leading-5 text-muted">{i.message}</p>
              </li>
            ))}
          </ul>
          <Field
            label="Gerekçe"
            htmlFor="labor-reason"
            error={missing && !reason.trim() ? "Devam etmek için gerekçe yaz." : undefined}
            hint="Örnek: Kadro eksikti, yerine kimse bulunamadı. Sağlık bilgisi yazma."
          >
            <Textarea
              id="labor-reason"
              data-autofocus
              value={reason}
              maxLength={300}
              aria-invalid={missing && !reason.trim() ? true : undefined}
              onChange={(e) => setReason(e.target.value)}
            />
          </Field>
        </ModalBody>
        <ModalFooter>
          <Button type="button" variant="secondary" onClick={onClose} disabled={saving}>Vazgeç</Button>
          <Button type="submit" loading={saving}>{publishing ? "Gerekçeyle yayınla" : "Kaydet"}</Button>
        </ModalFooter>
      </form>
    </Modal>
  );
}
