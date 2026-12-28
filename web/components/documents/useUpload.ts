"use client";

import { useRef, useState } from "react";
import { ApiClientError, cleanPhoto, uploadDocumentFile } from "@/lib/api-client";
import { fileProblem } from "@/lib/documents";

export type UploadJob = { files: File[]; fields: Record<string, string>; newVersion?: boolean };

// Dosyaları sırayla gönderir. Fotoğraf önce küçültülür; hepsi denetlenmeden hiçbiri gitmez.
// Bağlantı koparsa kalanlar elde durur, retry aynı işi sürdürür.
export function useUpload(mine: boolean, onDone: () => unknown) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rest, setRest] = useState<UploadJob | null>(null);
  const running = useRef(false); // çift dokunuş

  async function send(job: UploadJob) {
    if (running.current || job.files.length === 0) return false;
    running.current = true;
    setBusy(true);
    setError(null);
    setRest(null);
    let sent = 0;
    try {
      const ready: { blob: Blob; name: string }[] = [];
      for (const file of job.files) {
        const blob = file.type.startsWith("image/") ? await cleanPhoto(file, 2400) : file;
        const problem = fileProblem(blob);
        if (problem) {
          setError(job.files.length > 1 ? `${file.name}: ${problem}` : problem);
          return false;
        }
        ready.push({ blob, name: blob === file ? file.name : `${file.name.replace(/\.[^.]*$/, "")}.jpg` });
      }
      for (const [i, { blob, name }] of ready.entries()) {
        await uploadDocumentFile(mine, blob, name, { ...job.fields, ...(job.newVersion && i === 0 ? { newVersion: "true" } : {}) });
        sent++;
      }
      return true;
    } catch (e) {
      setError(e instanceof ApiClientError ? e.message : "Dosya yüklenemedi. Tekrar dene.");
      if (!(e instanceof ApiClientError) || e.status === 0 || e.status >= 500)
        setRest({ ...job, files: job.files.slice(sent), newVersion: job.newVersion && sent === 0 });
      return false;
    } finally {
      running.current = false;
      setBusy(false);
      if (sent > 0) await onDone();
    }
  }

  return { busy, error, clear: () => { setError(null); setRest(null); }, send, retry: rest ? () => send(rest) : null };
}
