"use client";

import { useState } from "react";
import { ApiClientError } from "@/lib/api-client";
import { cn } from "@/lib/cn";
import { formatDayLong, weekDays } from "@/lib/date";
import { positionTone } from "@/lib/position-color";
import type { LeaveCheck, publishCheck, PublishLine } from "@/lib/publish-check";
import { Alert, Button, Field, Modal, ModalBody, ModalFooter, Textarea } from "@/components/ui";

const SHOWN = 4; // başlık başına görünen satır; gerisi açılır
const LISTED = 5; // bu kadar taslağa kadar tek tek yazılır, fazlası gün gün sayılır

type Check = ReturnType<typeof publishCheck>;

// Haftayı yayınlamadan önceki tek bakış: ne yayınlanacak, kime haber gidecek, göze çarpanlar.
// Yalnız bilgi verir. İşletme sıkı kanun denetimini seçtiyse gerekçe de burada yazılır.
export default function PublishModal({
  check,
  branchName,
  weekLabel,
  weekStartIso,
  leaveCheck,
  checksFailed,
  onRetryChecks,
  onClose,
  onPublish,
}: {
  check: Check;
  branchName: string;
  weekLabel: string;
  weekStartIso: string;
  leaveCheck: LeaveCheck;
  checksFailed: boolean;
  onRetryChecks: () => Promise<void>;
  onClose: () => void;
  onPublish: (reason?: string) => Promise<void>;
}) {
  const { drafts, pastCount, checks, blocking, blockingLines, reached, unreached } = check;
  const draftCount = drafts.length;
  const incomplete = checksFailed || leaveCheck === "failed";
  const [retrying, setRetrying] = useState(false);
  const [reason, setReason] = useState("");
  const [missing, setMissing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (blocking.length > 0 && !reason.trim()) {
      setMissing(true);
      document.getElementById("publish-reason")?.focus(); // uzun listede alan ekran dışında kalabilir
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onPublish(blocking.length > 0 ? reason.trim() : undefined);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Yayınlanamadı. Tekrar dene.");
      setSaving(false);
    }
  }

  async function retry() {
    setRetrying(true);
    await onRetryChecks();
    setRetrying(false);
  }

  return (
    <Modal title="Haftayı yayınla" description={`${branchName}, ${weekLabel}`} onClose={onClose} dismissible={!saving}>
      <form onSubmit={submit} noValidate>
        <ModalBody>
          {error && <Alert tone="danger">{error}</Alert>}

          <section>
            <h3 className="text-sm font-medium text-ink">{draftCount} taslak yayınlanacak</h3>
            {drafts.length <= LISTED ? <DraftList drafts={drafts} /> : <DayCounts drafts={drafts} weekStartIso={weekStartIso} />}
            {pastCount > 0 && <p className="mt-2 text-[13px] leading-5 text-muted">{pastCount === draftCount ? "Hepsi" : `${pastCount} tanesi`} geçmiş günlerde.</p>}
          </section>

          <section className="border-b border-line pb-4">
            <h3 className="text-sm font-medium text-ink">{reached.length > 0 ? `${reached.length} kişiye haber gidecek` : "Kimseye haber gitmeyecek"}</h3>
            {reached.length > 0 && <p className="mt-1 text-[13px] leading-5 text-muted wrap-anywhere">{reached.join(", ")}</p>}
            {unreached.length > 0 && (
              <p className="mt-2 text-[13px] leading-5 text-warning-ink wrap-anywhere">Hesabı yok, sen haber ver: {unreached.join(", ")}</p>
            )}
          </section>

          {incomplete && (
            <Alert tone="warning" title="Kontrollerin bir kısmı alınamadı">
              Aşağıdaki liste eksik olabilir. Yine de yayınlayabilirsin.
              <span className="mt-2 block"><Button type="button" size="sm" variant="secondary" loading={retrying} onClick={retry}>Yeniden dene</Button></span>
            </Alert>
          )}

          {blocking.length > 0 && (
            <section className="space-y-3">
              <LineList title="Gerekçe isteyen kanun sınırları" lines={blockingLines} />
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
              {checks.map((c) => <LineList key={c.title} title={c.title} lines={c.lines} />)}
              <p className="text-xs text-muted">Bunlar yayınlamana engel değil.</p>
            </section>
          ) : blocking.length === 0 && !incomplete && (
            <p className="text-sm text-ink-soft">Planda göze çarpan bir eksik yok.</p>
          )}

          {leaveCheck === "hidden" && <p className="text-[13px] leading-5 text-muted">İzinleri görme yetkin yok, izinli olan var mı bakılmadı.</p>}
        </ModalBody>
        <ModalFooter>
          <Button type="button" variant="secondary" onClick={onClose} disabled={saving}>Vazgeç</Button>
          <Button type="submit" loading={saving} disabled={draftCount === 0}>{`${draftCount} vardiyayı yayınla`}</Button>
        </ModalFooter>
      </form>
    </Modal>
  );
}

function LineList({ title, lines }: { title: string; lines: PublishLine[] }) {
  const [open, setOpen] = useState(false);
  const rest = lines.length - SHOWN;
  return (
    <div>
      <h3 className="text-sm font-medium text-ink">{title}</h3>
      <ul className="mt-1 space-y-1 text-[13px] leading-5 text-muted">
        {(open ? lines : lines.slice(0, SHOWN)).map((l, i) => (
          <li key={i} className="wrap-anywhere">
            {l.more ? <span className="font-medium text-ink-soft">{l.text}</span> : l.text}
            {l.more && <ul className="space-y-0.5 pl-3">{l.more.map((m, j) => <li key={j}>{m}</li>)}</ul>}
          </li>
        ))}
      </ul>
      {!open && rest > 0 && (
        <button type="button" onClick={() => setOpen(true)} className="mt-1 text-[13px] font-medium text-ink underline underline-offset-2 max-sm:min-h-11">
          {rest} tane daha göster
        </button>
      )}
    </div>
  );
}

function DraftList({ drafts }: { drafts: Check["drafts"] }) {
  return (
    <ul className="mt-2 space-y-1.5 text-[13px] leading-5 text-ink-soft">
      {drafts.map((d) => (
        <li key={d.id} className="flex gap-2.5">
          <span aria-hidden="true" style={{ backgroundColor: positionTone(d.color) }} className="mt-1 h-3 w-1.5 shrink-0 rounded-sm" />
          <span className="wrap-anywhere">
            <span className="font-medium text-ink">{d.who ?? "Açık vardiya"}</span>, {formatDayLong(d.day)} <span className="whitespace-nowrap tabular-nums">{d.time}</span>, {d.position}
          </span>
        </li>
      ))}
    </ul>
  );
}

// Haftanın yedi günü yan yana, çizelgedeki sırayla; taslağı olmayan gün soluk.
function DayCounts({ drafts, weekStartIso }: { drafts: Check["drafts"]; weekStartIso: string }) {
  return (
    <ul className="mt-2 grid grid-cols-7 gap-1">
      {weekDays(weekStartIso).map((day) => {
        const count = drafts.filter((d) => d.day === day.iso).length;
        return (
          <li key={day.iso} className={cn("rounded-lg py-2 text-center", count > 0 ? "bg-accent-soft text-ink" : "bg-subtle text-muted")}>
            <span aria-hidden="true" className="block text-xs">{day.name} {Number(day.iso.slice(8, 10))}</span>
            <span aria-hidden="true" className="block text-base font-semibold leading-6 tabular-nums">{count}</span>
            <span className="sr-only">{formatDayLong(day.iso)}, {count} taslak</span>
          </li>
        );
      })}
    </ul>
  );
}
