"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Banknote } from "lucide-react";
import { ApiClientError, requestAdvance, withdrawAdvance } from "@/lib/api-client";
import { formatDayShort } from "@/lib/date";
import { formatMoney } from "@/lib/format";
import { parseMoney } from "@/lib/pay";
import type { MyPayItemDto } from "@/lib/types";
import { Alert, Button, Card, CardBody, Field, Input, Modal, ModalBody, ModalFooter, Textarea } from "@/components/ui";

// Personelin avans isteği: bekleyen talep satır olarak durur, geri çekilebilir.
export default function AdvanceRequest({ allowed, pending }: { allowed: boolean; pending: MyPayItemDto | null }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [amountText, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    const amount = parseMoney(amountText);
    if (amount === null) return setError("Tutarı sıfırdan büyük, en çok 1.000.000 TL olarak yaz.");
    setBusy(true);
    setError(null);
    try {
      await requestAdvance({ amount, note: note.trim() || null });
      setOpen(false);
      setAmount("");
      setNote("");
      setSent(true);
      router.refresh();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Talep gönderilemedi.");
    } finally {
      setBusy(false);
    }
  }

  async function withdraw(id: string) {
    setBusy(true);
    setError(null);
    try {
      await withdrawAdvance(id);
      setSent(false);
      router.refresh();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Talep geri çekilemedi.");
    } finally {
      setBusy(false);
    }
  }

  if (!allowed && !pending) return null;

  return (
    <div className="space-y-2">
      {sent && pending && <Alert tone="success" onDismiss={() => setSent(false)}>Talebin işletme sahibine gitti.</Alert>}
      {error && !open && <Alert tone="danger">{error}</Alert>}
      {pending ? (
        <Card>
          <CardBody className="flex items-center gap-3">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-ink">
                <span className="tabular-nums">{formatMoney(pending.amount)}</span> avans talebin bekliyor
              </p>
              <p className="text-[13px] text-muted wrap-anywhere">
                {formatDayShort(pending.givenOn)}
                {pending.note && `, ${pending.note}`}
              </p>
            </div>
            <Button type="button" variant="secondary" size="lg" loading={busy} onClick={() => withdraw(pending.id)}>Geri çek</Button>
          </CardBody>
        </Card>
      ) : (
        <Button type="button" variant="secondary" size="lg" leftIcon={<Banknote />} className="w-full panel:w-auto" onClick={() => { setError(null); setOpen(true); }}>
          Avans iste
        </Button>
      )}
      {open && (
        <Modal title="Avans iste" description="İşletme sahibi onaylayınca bildirim alırsın." onClose={() => setOpen(false)} dismissible={!busy}>
          <form onSubmit={submit} noValidate>
            <ModalBody>
              {error && <Alert tone="danger">{error}</Alert>}
              <Field label="Tutar (TL)" htmlFor="advance-amount">
                <Input id="advance-amount" controlSize="lg" inputMode="decimal" autoComplete="off" data-autofocus className="tabular-nums" value={amountText} onChange={(e) => setAmount(e.target.value)} />
              </Field>
              <Field label="Not" htmlFor="advance-note" optional>
                <Textarea id="advance-note" rows={2} maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} />
              </Field>
            </ModalBody>
            <ModalFooter>
              <Button type="button" variant="secondary" size="lg" onClick={() => setOpen(false)} disabled={busy}>Vazgeç</Button>
              <Button type="submit" size="lg" loading={busy}>Talebi gönder</Button>
            </ModalFooter>
          </form>
        </Modal>
      )}
    </div>
  );
}
