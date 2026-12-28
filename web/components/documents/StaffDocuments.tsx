"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ApiClientError, deleteDocumentFile } from "@/lib/api-client";
import { formatDate } from "@/lib/date";
import { myStateText } from "@/lib/documents";
import { DocumentFileStatus, DocumentState, type DocumentDetailDto, type DocumentFileDto } from "@/lib/types";
import { Alert, Badge, Button, Card, Field, Input, useConfirm } from "@/components/ui";
import FilePick, { UploadError } from "./FilePick";
import FileRow from "./FileRow";
import { useUpload } from "./useUpload";

// Personelin Belgelerim ekranı: ne istendiği, ne durumda olduğu ve dosya gönderme.
export default function StaffDocuments({ documents }: { documents: DocumentDetailDto[] }) {
  return (
    <Card>
      <ul className="divide-y divide-line">
        {documents.map((d) => <li key={d.id ?? d.typeId} className="px-5 py-4"><Row doc={d} /></li>)}
      </ul>
    </Card>
  );
}

function Row({ doc }: { doc: DocumentDetailDto }) {
  const router = useRouter();
  const { confirm, confirmDialog } = useConfirm();
  const [files, setFiles] = useState<File[] | null>(null); // son tarih sorulurken bekleyen
  const [until, setUntil] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [withdrawing, setWithdrawing] = useState(false);
  const upload = useUpload(true, () => router.refresh());
  const status = myStateText(doc);

  const send = (chosen: File[], expiresOn = "") =>
    void upload
      .send({
        files: chosen,
        newVersion: false,
        fields: { ...(doc.id ? { documentId: doc.id } : { typeId: doc.typeId! }), ...(expiresOn ? { expiresOn } : {}) },
      })
      .then((ok) => ok && setFiles(null));

  function pick(chosen: File[]) {
    if (chosen.length === 0) return;
    if (doc.hasExpiry) { upload.clear(); setUntil(""); setFiles(chosen); }
    else send(chosen);
  }

  async function withdraw(file: DocumentFileDto) {
    if (!(await confirm({ title: "Dosya geri çekilsin mi?", description: `"${file.name}" silinir, gerekirse yeniden gönderirsin.`, confirmLabel: "Geri çek", tone: "danger" }))) return;
    setWithdrawing(true);
    setError(null);
    try {
      await deleteDocumentFile(file.id);
      router.refresh();
    } catch (e) {
      setError(e instanceof ApiClientError ? e.message : "Geri çekilemedi. Tekrar dene.");
    } finally {
      setWithdrawing(false);
    }
  }

  const note = (f: DocumentFileDto) =>
    f.status === DocumentFileStatus.Pending ? "Gönderdin, bakılmayı bekliyor"
    : f.status === DocumentFileStatus.Rejected ? `Geri çevrildi${f.rejectNote ? `: ${f.rejectNote}` : ""}`
    : undefined;

  return (
    <div className="space-y-3">
      {confirmDialog}
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
        <h2 className="min-w-0 wrap-anywhere text-[15px] font-medium text-ink">{doc.name}</h2>
        <Badge tone={status.tone} quiet={doc.state === DocumentState.Ok}>{status.text}</Badge>
      </div>
      {error && <Alert tone="danger" onDismiss={() => setError(null)}>{error}</Alert>}
      {upload.error && <UploadError error={upload.error} onRetry={upload.retry} onDismiss={upload.clear} />}
      {doc.files.length > 0 && (
        <ul>
          {doc.files.map((f) => (
            <FileRow
              key={f.id}
              file={{ ...f, uploadedByName: null }}
              note={note(f) ?? (doc.expiresOn ? `${formatDate(doc.expiresOn)} gününe kadar` : undefined)}
              removeLabel="Geri çek"
              disabled={withdrawing || upload.busy}
              onRemove={f.status === DocumentFileStatus.Pending ? () => void withdraw(f) : undefined}
            />
          ))}
        </ul>
      )}
      {files ? (
        <form
          className="space-y-3"
          onSubmit={(e: FormEvent) => { e.preventDefault(); send(files, until); }}
        >
          <Field label="Son geçerlilik tarihi" htmlFor={`until-${doc.id ?? doc.typeId}`} optional hint="Belgenin üstünde yazıyorsa gir.">
            <Input id={`until-${doc.id ?? doc.typeId}`} type="date" value={until} onChange={(e) => setUntil(e.target.value)} />
          </Field>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" className="h-11!" loading={upload.busy}>Gönder</Button>
            <Button type="button" variant="secondary" className="h-11!" disabled={upload.busy} onClick={() => setFiles(null)}>Vazgeç</Button>
          </div>
        </form>
      ) : (
        <FilePick label="Dosya gönder" loading={upload.busy} onFiles={pick} />
      )}
    </div>
  );
}
