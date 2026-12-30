"use client";

import { useState } from "react";
import { ApiClientError } from "@/lib/api-client";
import { issueKey } from "@/lib/labor-rules";
import type { publishCheck } from "@/lib/publish-check";
import { Alert, Button, Field, Modal, ModalBody, ModalFooter, Textarea } from "@/components/ui";

const SHOWN = 4; // başlık başına görünen satır; gerisi açılır

// Haftayı yayınlamadan önceki tek bakış: göze çarpanlar ve kime haber gideceği.
// Yalnız bilgi verir. İşletme sıkı kanun denetimini seçtiyse gerekçe de burada yazılır.
export default function PublishModal({
  check,
  weekLabel,
  onClose,
  onPublish,
}: {
  check: ReturnType<typeof publishCheck>;
  weekLabel: string;
  onClose: () => void;
  onPublish: (reason?: string) => Promise<void>;
}) {
  const { draftCount, checks, blocking, reached, unreached } = check;
  const [reason, setReason] = useState("");
  const [missing, setMissing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (blocking.length > 0 && !reason.trim()) { setMissing(true); return; }
    setSaving(true);
    setError(null);
    try {
      await onPublish(blocking.length > 0 ? reason.trim() : undefined);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Yayınlanamadı. Tekrar dene.");
      setSaving(false);
    }
  }

  return (
    <Modal title="Haftayı yayınla" description={`${weekLabel}, ${draftCount} taslak vardiya`} onClose={onClose} dismissible={!saving}>
      <form onSubmit={submit} noValidate>
        <ModalBody>
          {error && <Alert tone="danger">{error}</Alert>}

          {blocking.length > 0 && (
            <section className="space-y-3">
              <LineList title="Gerekçe isteyen kanun sınırları" lines={blocking.map((i) => ({ key: issueKey(i), text: `${i.userFullName}: ${i.message}` }))} />
              <Field
                label="Gerekçe"
                htmlFor="publish-reason"
                error={missing && !reason.trim() ? "Yayınlamak için gerekçe yaz." : undefined}
                hint="Hepsine işlenir. Örnek: Kadro eksikti, yerine kimse bulunamadı. Sağlık bilgisi yazma."
              >
                <Textarea id="publish-reason" rows={2} value={reason} maxLength={300} aria-invalid={missing && !reason.trim() ? true : undefined} onChange={(e) => setReason(e.target.value)} />
              </Field>
            </section>
          )}

          {checks.length > 0 ? (
            <section className="space-y-4">
              {checks.map((c) => <LineList key={c.title} title={c.title} lines={c.lines.map((text, i) => ({ key: `${i}`, text }))} />)}
              <p className="text-xs text-muted">Bunlar yayınlamana engel değil.</p>
            </section>
          ) : blocking.length === 0 && (
            <p className="text-sm text-ink-soft">Planda göze çarpan bir eksik yok.</p>
          )}

          <section className="border-t border-line pt-4">
            <h3 className="text-sm font-medium text-ink">{reached.length > 0 ? `${reached.length} kişiye haber gidecek` : "Kimseye haber gitmeyecek"}</h3>
            {reached.length > 0 && <p className="mt-1 text-[13px] leading-5 text-muted wrap-anywhere">{reached.join(", ")}</p>}
            {unreached.length > 0 && (
              <p className="mt-2 text-[13px] leading-5 text-warning-ink wrap-anywhere">Hesabı yok, sen haber ver: {unreached.join(", ")}</p>
            )}
          </section>
        </ModalBody>
        <ModalFooter>
          <Button type="button" variant="secondary" onClick={onClose} disabled={saving}>Vazgeç</Button>
          <Button type="submit" loading={saving} disabled={draftCount === 0}>{`${draftCount} vardiyayı yayınla`}</Button>
        </ModalFooter>
      </form>
    </Modal>
  );
}

function LineList({ title, lines }: { title: string; lines: { key: string; text: string }[] }) {
  const [open, setOpen] = useState(false);
  const rest = lines.length - SHOWN;
  return (
    <div>
      <h3 className="text-sm font-medium text-ink">{title}</h3>
      <ul className="mt-1 space-y-1 text-[13px] leading-5 text-muted">
        {(open ? lines : lines.slice(0, SHOWN)).map((l) => <li key={l.key} className="wrap-anywhere">{l.text}</li>)}
      </ul>
      {!open && rest > 0 && (
        <button type="button" onClick={() => setOpen(true)} className="mt-1 text-[13px] font-medium text-ink underline underline-offset-2 max-sm:min-h-11">
          {rest} tane daha göster
        </button>
      )}
    </div>
  );
}
