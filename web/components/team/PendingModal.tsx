"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ApiClientError, resendInvite, setStaffEmail } from "@/lib/api-client";
import type { StaffDto } from "@/lib/types";
import { Avatar, Button, Input, Modal, ModalBody, ModalFooter } from "@/components/ui";

type Result = { ok: boolean; text: string };

// Hesabını açmamış kişiler: kod göster, daveti yeniden gönder ya da e-posta ekle. Sonuç satırında yazar.
export default function PendingModal({ people, onClose, onShowCode }: {
  people: StaffDto[];
  onClose: () => void;
  onShowCode: (person: { id: string; fullName: string }) => void;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [adding, setAdding] = useState<{ id: string; email: string } | null>(null); // satır içi e-posta formu
  const [results, setResults] = useState<Record<string, Result>>({});

  async function run(id: string, action: () => Promise<void>, done: string): Promise<boolean> {
    setBusy(id);
    setResults((all) => Object.fromEntries(Object.entries(all).filter(([key]) => key !== id)));
    let result: Result = { ok: true, text: done };
    try {
      await action();
    } catch (err) {
      result = { ok: false, text: err instanceof ApiClientError ? err.message : "İşlem tamamlanamadı. Tekrar dene." };
    }
    setResults((all) => ({ ...all, [id]: result }));
    setBusy(null);
    return result.ok;
  }

  async function addEmail(e: FormEvent) {
    e.preventDefault();
    if (!adding) return;
    const { id } = adding;
    const address = adding.email.trim();
    if (!address) return;
    if (!(await run(id, () => setStaffEmail(id, address), `Davet ${address} adresine gönderildi.`))) return;
    setAdding(null);
    router.refresh();
  }

  return (
    <Modal title="Hesabını açmayanlar" description="Hesabı olmayan kişi çizelgeyi göremez, bildirim almaz, giriş çıkışını kendi yapamaz." size="lg" onClose={onClose}>
      <ModalBody>
        {people.length === 0 && <p className="text-sm text-muted">Herkes hesabını açtı.</p>}
        <ul className="divide-y divide-line">
          {people.map((m) => (
            <li key={m.id} className="py-3 first:pt-0 last:pb-0">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex min-w-0 flex-1 basis-44 items-center gap-3">
                  <Avatar name={m.fullName} toned />
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-ink">{m.fullName}</p>
                    <p className="break-all text-xs text-muted">{m.email ?? "E-posta yok"}</p>
                  </div>
                </div>
                <div className="flex gap-2">
                  <Button type="button" variant="secondary" size="sm" onClick={() => onShowCode({ id: m.id, fullName: m.fullName })}>
                    Kod göster<span className="sr-only">: {m.fullName}</span>
                  </Button>
                  {m.email ? (
                    <Button type="button" variant="ghost" size="sm" loading={busy === m.id} disabled={busy !== null}
                      onClick={() => void run(m.id, () => resendInvite(m.id), "Davet yeniden gönderildi.")}>
                      Yeniden gönder<span className="sr-only">: {m.fullName}</span>
                    </Button>
                  ) : (
                    <Button type="button" variant="ghost" size="sm" disabled={busy !== null} aria-expanded={adding?.id === m.id}
                      onClick={() => setAdding(adding?.id === m.id ? null : { id: m.id, email: "" })}>
                      E-posta ekle<span className="sr-only">: {m.fullName}</span>
                    </Button>
                  )}
                </div>
              </div>
              {adding?.id === m.id && !m.email && (
                <form onSubmit={addEmail} className="mt-2 flex flex-wrap gap-2">
                  <Input type="email" required autoFocus aria-label={`${m.fullName} için e-posta`} placeholder="E-posta" className="min-w-0 flex-1 basis-48 w-auto!"
                    value={adding.email} onChange={(e) => setAdding({ id: m.id, email: e.target.value })} />
                  <Button type="submit" loading={busy === m.id} disabled={busy !== null}>Davet gönder</Button>
                </form>
              )}
              {results[m.id] && (
                <p role={results[m.id].ok ? "status" : "alert"} className={results[m.id].ok ? "mt-1.5 text-xs text-success-ink" : "mt-1.5 text-xs text-danger"}>
                  {results[m.id].text}
                </p>
              )}
            </li>
          ))}
        </ul>
      </ModalBody>
      <ModalFooter>
        <Button type="button" variant="secondary" onClick={onClose}>Kapat</Button>
      </ModalFooter>
    </Modal>
  );
}
