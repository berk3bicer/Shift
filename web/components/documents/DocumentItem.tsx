"use client";

import { useState, type FormEvent } from "react";
import { CalendarDays, FilePlus2, Trash2, X } from "lucide-react";
import { ApiClientError, decideDocumentFile, deleteDocument, deleteDocumentFile, markDocument, setDocumentExpiry } from "@/lib/api-client";
import { stateText } from "@/lib/documents";
import { DocumentFileStatus, DocumentState, type DocumentDetailDto, type DocumentFileDto } from "@/lib/types";
import { formatDate } from "@/lib/date";
import { ActionMenu, Alert, Badge, Button, Field, Input, useConfirm, type MenuAction } from "@/components/ui";
import FilePick, { UploadError } from "./FilePick";
import FileRow from "./FileRow";
import { useUpload } from "./useUpload";

// Bir kişinin bir belgesi: durum, dosyalar ve yapılabilecek her şey. Belgeler sayfasındaki pencere de
// kişi sayfasındaki satır da bunu çizer.
type Step =
  | { kind: "upload"; files: File[]; newVersion: boolean }
  | { kind: "paper" }
  | { kind: "date" }
  | { kind: "reject" };

export default function DocumentItem({ userId, personName, doc, hasExpiry, canEdit, showName = true, onChanged }: {
  userId: string;
  personName: string;
  doc: DocumentDetailDto;
  hasExpiry: boolean;
  canEdit: boolean;
  showName?: boolean;
  onChanged: () => unknown;
}) {
  const [step, setStep] = useState<Step | null>(null);
  const [until, setUntil] = useState("");
  const [acceptPick, setAcceptPick] = useState<string | null>(null); // null: kişinin yazdığı tarih geçerli
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [versionPick, setVersionPick] = useState(false);
  const { confirm, confirmDialog } = useConfirm();
  const upload = useUpload(false, onChanged);
  const working = busy || upload.busy;

  const accepted = doc.files.filter((f) => f.status === DocumentFileStatus.Accepted);
  const waiting = doc.files.filter((f) => f.status === DocumentFileStatus.Pending);
  const rejected = doc.files.filter((f) => f.status === DocumentFileStatus.Rejected);
  const previous = doc.previous ?? [];
  const acceptUntil = acceptPick ?? waiting[0]?.proposedExpiresOn ?? "";
  const status = stateText(doc);
  const target = doc.id ? { documentId: doc.id } : { typeId: doc.typeId! };

  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await action();
      setStep(null);
      await onChanged();
    } catch (e) {
      setError(e instanceof ApiClientError ? e.message : "Kaydedilemedi. Tekrar dene.");
    } finally {
      setBusy(false);
    }
  }

  function open(next: Step) {
    setError(null);
    upload.clear();
    setNote("");
    setUntil(next.kind === "date" ? doc.expiresOn ?? "" : waiting[0]?.proposedExpiresOn ?? "");
    setStep(next);
  }

  const sendFiles = (files: File[], newVersion: boolean, expiresOn = "") =>
    void upload.send({ files, newVersion, fields: { userId, ...(doc.id ? { documentId: doc.id } : { typeId: doc.typeId! }), ...(expiresOn ? { expiresOn } : {}) } as Record<string, string> }).then((ok) => ok && setStep(null));

  function pick(files: File[], newVersion: boolean) {
    setVersionPick(false);
    if (files.length === 0) return;
    if (hasExpiry) open({ kind: "upload", files, newVersion });
    else sendFiles(files, newVersion);
  }

  async function remove(file: DocumentFileDto) {
    const last = file.status === DocumentFileStatus.Accepted && accepted.length === 1 && !doc.onPaper;
    if (!(await confirm({
      title: "Dosya silinsin mi?",
      description: `"${file.name}" kalıcı olarak silinir.${last ? " Belge eksik görünür." : ""}`,
      confirmLabel: "Sil",
      tone: "danger",
    }))) return;
    await run(() => deleteDocumentFile(file.id));
  }

  async function markMissing() {
    if (!(await confirm({ title: "Belge eksik mi sayılsın?", description: `${personName} için "${doc.name}" eksik görünür.`, confirmLabel: "Eksik say" }))) return;
    await run(() => markDocument({ userId, ...target, received: false, expiresOn: null }));
  }

  async function removeDocument() {
    if (!(await confirm({
      title: "Belge silinsin mi?",
      description: `"${doc.name}" ve dosyaları kalıcı olarak silinir.`,
      confirmLabel: "Sil",
      tone: "danger",
    }))) return;
    await run(() => deleteDocument(doc.id!));
  }

  const menu: MenuAction[] = canEdit
    ? [
        ...(accepted.length > 0 ? [{ label: "Yeni sürüm yükle", icon: <FilePlus2 />, onSelect: () => setVersionPick(true) }] : []),
        ...(doc.id && (accepted.length > 0 || doc.onPaper) && (hasExpiry || doc.expiresOn) ? [{ label: "Son tarihi değiştir", icon: <CalendarDays />, onSelect: () => open({ kind: "date" }) }] : []),
        ...(doc.onPaper && accepted.length === 0 ? [{ label: "Eksik say", icon: <X />, onSelect: () => void markMissing() }] : []),
        ...(doc.id && !doc.typeId ? [{ label: "Belgeyi sil", icon: <Trash2 />, onSelect: () => void removeDocument() }] : []),
      ]
    : [];

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!step) return;
    if (step.kind === "upload") sendFiles(step.files, step.newVersion, until);
    else if (step.kind === "paper") void run(() => markDocument({ userId, ...target, received: true, expiresOn: until || null }));
    else if (step.kind === "date") void run(() => setDocumentExpiry(doc.id!, until || null));
    else void run(() => decideDocumentFile(waiting[0].id, { accept: false, fileIds: waiting.map((f) => f.id), note: note.trim() }));
  }

  const dateId = `until-${doc.id ?? doc.typeId}`;
  const fileRow = (f: DocumentFileDto, extra?: string) => (
    <FileRow key={f.id} file={f} note={extra} disabled={working} onRemove={canEdit ? () => void remove(f) : undefined} />
  );

  return (
    <div className="space-y-3">
      {confirmDialog}
      <div className="flex items-start gap-2">
        <div className="flex min-h-11 min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1">
          {showName && <h3 className="min-w-0 wrap-anywhere text-sm font-semibold text-ink">{doc.name}</h3>}
          <Badge tone={status.tone} quiet={doc.state === DocumentState.Ok}>{status.text}</Badge>
          {doc.onPaper && accepted.length === 0 && <span className="text-xs text-muted">Elden alındı</span>}
        </div>
        {menu.length > 0 && <ActionMenu label={`${doc.name}: diğer işlemler`} items={menu} />}
      </div>

      {error && <Alert tone="danger" onDismiss={() => setError(null)}>{error}</Alert>}
      {upload.error && <UploadError error={upload.error} onRetry={upload.retry} onDismiss={upload.clear} />}

      {waiting.length > 0 && (
        <div className="rounded-lg bg-info-soft px-2 py-2">
          <p className="px-1.5 text-[13px] font-medium text-info-ink">Gönderdiği dosya bakılmayı bekliyor</p>
          <ul>{waiting.map((f) => fileRow(f, f.proposedExpiresOn ? `Yazdığı son tarih: ${formatDate(f.proposedExpiresOn)}` : undefined))}</ul>
          {canEdit && step?.kind !== "reject" && (
            <div className="mt-1 flex flex-wrap items-end gap-2 px-1.5">
              {hasExpiry && (
                <Field label="Son geçerlilik tarihi" htmlFor={`${dateId}-onay`} className="w-full sm:w-48">
                  <Input id={`${dateId}-onay`} type="date" value={acceptUntil} onChange={(e) => setAcceptPick(e.target.value)} />
                </Field>
              )}
              <Button type="button" className="h-11!" loading={busy} disabled={working}
                onClick={() => void run(() => decideDocumentFile(waiting[0].id, { accept: true, fileIds: waiting.map((f) => f.id), expiresOn: hasExpiry ? acceptUntil || null : null }))}>
                Kabul et
              </Button>
              <Button type="button" variant="secondary" className="h-11!" disabled={working} onClick={() => open({ kind: "reject" })}>Geri çevir</Button>
            </div>
          )}
        </div>
      )}

      {accepted.length > 0 && <ul>{accepted.map((f) => fileRow(f))}</ul>}
      {rejected.length > 0 && <ul>{rejected.map((f) => fileRow(f, `Geri çevrildi${f.rejectNote ? `: ${f.rejectNote}` : ""}`))}</ul>}
      {previous.length > 0 && (
        <details className="text-[13px]">
          <summary className="flex min-h-11 cursor-pointer items-center px-1.5 text-muted">Önceki dosyalar ({previous.length})</summary>
          <ul>{previous.map((f) => fileRow(f))}</ul>
        </details>
      )}

      {step ? (
        <form onSubmit={submit} className="space-y-3">
          {step.kind === "reject" ? (
            <Field label="Neden geri çeviriyorsun?" htmlFor={`${dateId}-neden`} hint="Kişi bu cümleyi görür.">
              <Input id={`${dateId}-neden`} required maxLength={200} autoFocus value={note} onChange={(e) => setNote(e.target.value)} />
            </Field>
          ) : (
            <Field label="Son geçerlilik tarihi" htmlFor={dateId} optional hint="30 gün kala sana ve belgenin sahibine bir kez haber gider.">
              <Input id={dateId} type="date" value={until} onChange={(e) => setUntil(e.target.value)} />
            </Field>
          )}
          {step.kind === "upload" && <p className="text-[13px] text-muted">{step.files.length === 1 ? step.files[0].name : `${step.files.length} dosya`}</p>}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" className="h-11!" variant={step.kind === "reject" ? "danger" : "primary"} loading={working}>
              {step.kind === "upload" ? "Yükle" : step.kind === "paper" ? "Teslim alındı" : step.kind === "date" ? "Kaydet" : "Geri çevir"}
            </Button>
            <Button type="button" variant="secondary" className="h-11!" disabled={working} onClick={() => setStep(null)}>Vazgeç</Button>
          </div>
        </form>
      ) : (
        canEdit && (
          <div className="flex flex-wrap items-center gap-2">
            {versionPick ? (
              <>
                <FilePick label="Yeni sürümün dosyasını seç" variant="primary" loading={upload.busy} disabled={working} onFiles={(f) => pick(f, true)} />
                <Button type="button" variant="secondary" className="h-11!" onClick={() => setVersionPick(false)}>Vazgeç</Button>
                <p className="w-full text-xs text-muted">Eski dosyalar “Önceki dosyalar”da durur.</p>
              </>
            ) : (
              <>
                <FilePick label="Dosya ekle" loading={upload.busy} disabled={working} onFiles={(f) => pick(f, false)} />
                {!doc.onPaper && accepted.length === 0 && (
                  <Button type="button" variant="ghost" className="h-11!" disabled={working}
                    onClick={() => (hasExpiry ? open({ kind: "paper" }) : void run(() => markDocument({ userId, ...target, received: true, expiresOn: null })))}>
                    Elden aldım
                  </Button>
                )}
              </>
            )}
          </div>
        )
      )}
    </div>
  );
}
