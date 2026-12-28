"use client";

import { useEffect, useState } from "react";
import { ApiClientError, fetchPersonDocuments } from "@/lib/api-client";
import type { PersonDocumentsDto } from "@/lib/types";
import { Alert, Modal, ModalBody, Spinner } from "@/components/ui";
import DocumentItem from "./DocumentItem";

export type DocumentRef = { userId: string; personName: string; name: string; typeId: string | null; id: string | null };

// Belgeler sayfasında hücreye dokununca açılan pencere. Dosyalar açılırken okunur.
export default function DocumentModal({ target, onClose, onChanged }: { target: DocumentRef; onClose: () => void; onChanged: () => void }) {
  const [data, setData] = useState<PersonDocumentsDto | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const { userId } = target;

  useEffect(() => {
    let live = true;
    fetchPersonDocuments(userId)
      .then((d) => live && setData(d))
      .catch((e) => live && setError(e instanceof ApiClientError ? e.message : "Belgeler okunamadı."));
    return () => { live = false; };
  }, [userId, version]);

  const doc = data?.documents.find((d) => (target.typeId ? d.typeId === target.typeId : d.id === target.id));

  return (
    <Modal title={target.name} description={target.personName} size="lg" onClose={onClose}>
      <ModalBody className="min-h-72">
        {error ? (
          <Alert tone="danger">{error}</Alert>
        ) : !data ? (
          <div className="flex justify-center py-10"><Spinner /></div>
        ) : doc ? (
          <>
            <DocumentItem
              key={target.typeId ?? target.id}
              userId={userId}
              personName={target.personName}
              doc={doc}
              hasExpiry={doc.hasExpiry}
              canEdit={data.canEdit}
              showName={false}
              onChanged={() => { setVersion((v) => v + 1); onChanged(); }}
            />
            {data.canEdit && <p className="text-xs text-muted">Yüklediğin dosyayı kişi de Belgelerim’de görür.</p>}
          </>
        ) : (
          <p className="text-sm text-muted">Bu belge artık listede yok.</p>
        )}
      </ModalBody>
    </Modal>
  );
}
