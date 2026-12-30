"use client";

import { useEffect, useState } from "react";
import { fetchAnnouncementReaders } from "@/lib/api-client";
import { formatInstant } from "@/lib/date";
import type { AnnouncementDto, AnnouncementReaderDto } from "@/lib/types";
import { Alert, Button, Modal, ModalBody, ModalFooter } from "@/components/ui";

// Duyuruyu kim okudu: önce okumayanlar, sonra okuyanlar ve okudukları saat.
export default function ReadersModal({ announcement, onClose }: { announcement: AnnouncementDto; onClose: () => void }) {
  const [people, setPeople] = useState<AnnouncementReaderDto[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    fetchAnnouncementReaders(announcement.id).then(
      (rows) => { if (live) setPeople(rows); },
      (e: unknown) => { if (live) setError(e instanceof Error ? e.message : "Okuyanlar alınamadı."); },
    );
    return () => { live = false; };
  }, [announcement.id]);

  const waiting = people?.filter((p) => !p.readAt) ?? [];
  const read = people?.filter((p) => p.readAt) ?? [];

  return (
    <Modal title="Kim okudu?" description={announcement.title} onClose={onClose}>
      <ModalBody>
        {error && <Alert tone="danger">{error}</Alert>}
        {!people && !error && <p className="text-sm text-muted" role="status">Yükleniyor...</p>}
        {waiting.length > 0 && (
          <section>
            <h3 className="text-sm font-medium text-ink">Henüz okumadı ({waiting.length})</h3>
            <ul className="mt-1.5 space-y-1.5 text-sm text-ink-soft">
              {waiting.map((p, i) => <li key={i} className="wrap-anywhere">{p.fullName}</li>)}
            </ul>
          </section>
        )}
        {read.length > 0 && (
          <section>
            <h3 className="text-sm font-medium text-ink">Okudu ({read.length})</h3>
            <ul className="mt-1.5 space-y-1.5 text-sm text-ink-soft">
              {read.map((p, i) => (
                <li key={i} className="flex items-baseline justify-between gap-4">
                  <span className="min-w-0 wrap-anywhere">{p.fullName}</span>
                  <span className="shrink-0 text-xs tabular-nums text-muted">{formatInstant(p.readAt!)}</span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </ModalBody>
      <ModalFooter>
        <Button type="button" variant="secondary" onClick={onClose}>Kapat</Button>
      </ModalFooter>
    </Modal>
  );
}
