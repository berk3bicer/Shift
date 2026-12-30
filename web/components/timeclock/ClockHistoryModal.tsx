"use client";

import { useEffect, useState } from "react";
import { ApiClientError, fetchClockHistory } from "@/lib/api-client";
import { historyByline, historySentence } from "@/lib/clock-history";
import type { ClockChangeDto } from "@/lib/types";
import { Alert, Button, Modal, ModalBody, Spinner } from "@/components/ui";

// Kaydın geçmişi: kim, ne zaman, neyi değiştirdi. En yenisi başta.
export default function ClockHistoryModal({ clockId, subject, onClose }: {
  clockId: string;
  subject: string; // ad ve gün
  onClose: () => void;
}) {
  const [items, setItems] = useState<ClockChangeDto[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let alive = true;
    fetchClockHistory(clockId)
      .then((list) => { if (alive) setItems(list); })
      .catch((e) => { if (alive) setError(e instanceof ApiClientError ? e.message : "Geçmiş alınamadı."); });
    return () => { alive = false; };
  }, [clockId, attempt]);

  return (
    <Modal title="Kaydın geçmişi" description={subject} onClose={onClose}>
      <ModalBody>
        {error ? (
          <>
            <Alert tone="danger">{error}</Alert>
            <Button type="button" variant="secondary" onClick={() => { setError(null); setAttempt((n) => n + 1); }}>Tekrar dene</Button>
          </>
        ) : items === null ? (
          <div className="flex justify-center py-6"><Spinner /></div>
        ) : items.length === 0 ? (
          <p className="py-2 text-sm text-muted">Bu kayıtta henüz bir değişiklik yok.</p>
        ) : (
          <ul className="divide-y divide-line">
            {items.map((c, i) => (
              <li key={i} className="space-y-0.5 py-3 first:pt-0 last:pb-0">
                <p className="text-sm tabular-nums text-ink">{historySentence(c)}</p>
                <p className="text-xs tabular-nums text-muted">{historyByline(c)}</p>
                {c.note && <p className="break-words text-xs text-muted">Neden: {c.note}</p>}
              </li>
            ))}
          </ul>
        )}
      </ModalBody>
    </Modal>
  );
}
