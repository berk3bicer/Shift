"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { FileCheck, Plus } from "lucide-react";
import type { PersonDocumentsDto } from "@/lib/types";
import { Button, Card, EmptyState, Field, Input } from "@/components/ui";
import DocumentItem from "./DocumentItem";
import FilePick, { UploadError } from "./FilePick";
import { useUpload } from "./useUpload";

// Kişi sayfasının Belgeler sekmesi.
export default function PersonDocuments({ data, personName }: { data: PersonDocumentsDto; personName: string }) {
  const router = useRouter();
  const refresh = () => router.refresh();

  return (
    <div className="space-y-3">
      {data.documents.length === 0 ? (
        <EmptyState bordered icon={<FileCheck />} title="Bu kişiden istenen belge yok" />
      ) : (
        <Card>
          <ul className="divide-y divide-line">
            {data.documents.map((d) => (
              <li key={d.typeId ?? d.id} className="px-5 py-4">
                <DocumentItem
                  userId={data.userId}
                  personName={personName}
                  doc={d}
                  hasExpiry={d.hasExpiry}
                  canEdit={data.canEdit}
                  onChanged={refresh}
                />
              </li>
            ))}
          </ul>
        </Card>
      )}
      {data.canEdit && (
        <>
          <OtherDocument userId={data.userId} onDone={refresh} />
          <p className="text-[13px] text-muted">Yüklediğin dosyayı kişi de Belgelerim’de görür. Sağlık raporu, sabıka kaydı ve eski tip kimlik fotokopisi yükleme.</p>
        </>
      )}
    </div>
  );
}

// Listede olmayan, yalnız bu kişide duran belge: adı yazılır, dosyasıyla açılır.
function OtherDocument({ userId, onDone }: { userId: string; onDone: () => void }) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const upload = useUpload(false, onDone);

  if (!open) return <Button type="button" variant="secondary" className="h-11!" leftIcon={<Plus />} onClick={() => setOpen(true)}>Başka belge ekle</Button>;

  return (
    <Card className="space-y-3 px-5 py-4">
      <form onSubmit={(e: FormEvent) => e.preventDefault()}>
        <Field label="Belgenin adı" htmlFor="other-title">
          <Input id="other-title" autoFocus maxLength={80} value={title} onChange={(e) => setTitle(e.target.value)} />
        </Field>
      </form>
      {upload.error && <UploadError error={upload.error} onRetry={upload.retry} onDismiss={upload.clear} />}
      <div className="flex flex-wrap gap-2">
        <FilePick
          label="Dosya seç"
          variant="primary"
          multiple={false}
          loading={upload.busy}
          disabled={title.trim().length < 2}
          onFiles={(files) => void upload.send({ files, fields: { userId, title: title.trim() } }).then((ok) => { if (ok) { setTitle(""); setOpen(false); } })}
        />
        <Button type="button" variant="secondary" className="h-11!" disabled={upload.busy} onClick={() => setOpen(false)}>Vazgeç</Button>
      </div>
    </Card>
  );
}
