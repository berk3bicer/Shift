"use client";

import { useState, type FormEvent } from "react";
import { ApiClientError, decideAdvance } from "@/lib/api-client";
import { todayIso } from "@/lib/date";
import { formatMoney } from "@/lib/format";
import { shiftMonth } from "@/lib/hours";
import { monthName, parseMoney } from "@/lib/pay";
import type { PayItemDto } from "@/lib/types";
import { Alert, Button, Field, Input, Modal, ModalBody, ModalFooter, Select, Textarea } from "@/components/ui";
import PartsFields from "@/components/pay/PartsFields";

// Personelin avans talebine karar. Onayda tutar, ay ve taksit değiştirilebilir; rette not yazılabilir.
export default function DecideAdvanceModal({
  item,
  approve,
  onClose,
  onDone,
}: {
  item: PayItemDto;
  approve: boolean;
  onClose: () => void;
  onDone: (text: string) => void;
}) {
  const current = todayIso().slice(0, 7);
  const months = Array.from({ length: 14 }, (_, i) => shiftMonth(current, i - 1));
  const [amountText, setAmount] = useState(String(item.amount).replace(".", ","));
  const [month, setMonth] = useState(current);
  const [parts, setParts] = useState(1);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const amount = parseMoney(amountText);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (saving) return;
    if (approve && amount === null) return setError("Tutarı sıfırdan büyük, en çok 1.000.000 TL olarak yaz.");
    setSaving(true);
    setError(null);
    try {
      await decideAdvance(item.id, {
        approve,
        ...(approve ? { amount: amount!, month: `${month}-01`, parts } : { parts: 1 }),
        note: note.trim() || null,
      });
      onDone(approve ? `${item.fullName} için avans onaylandı.` : `${item.fullName} için avans talebi reddedildi.`);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Karar kaydedilemedi.");
      setSaving(false);
    }
  }

  return (
    <Modal
      title={approve ? "Avansı onayla" : "Avans talebini reddet"}
      description={`${item.fullName} ${formatMoney(item.amount)} istiyor.`}
      onClose={onClose}
      dismissible={!saving}
    >
      <form onSubmit={submit} noValidate>
        <ModalBody>
          {error && <Alert tone="danger">{error}</Alert>}
          {approve && (
            <>
              <div className="grid grid-cols-2 gap-3 max-[359px]:grid-cols-1">
                <Field label="Tutar (TL)" htmlFor="decide-amount">
                  <Input id="decide-amount" inputMode="decimal" autoComplete="off" className="text-right tabular-nums" value={amountText} onChange={(e) => setAmount(e.target.value)} />
                </Field>
                <Field label="Hangi ayın hesabına" htmlFor="decide-month">
                  <Select id="decide-month" value={month} onChange={(e) => setMonth(e.target.value)}>
                    {months.map((m) => (
                      <option key={m} value={m}>{monthName(m, "")}</option>
                    ))}
                  </Select>
                </Field>
              </div>
              <PartsFields id="decide-parts" amount={amount} month={month} parts={parts} onChange={setParts} />
            </>
          )}
          <Field label="Not" htmlFor="decide-note" optional hint="Personele iletilir.">
            <Textarea id="decide-note" rows={2} maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
        </ModalBody>
        <ModalFooter>
          <Button type="button" variant="secondary" onClick={onClose} disabled={saving}>Vazgeç</Button>
          <Button type="submit" variant={approve ? "primary" : "danger"} loading={saving}>{approve ? "Onayla" : "Reddet"}</Button>
        </ModalFooter>
      </form>
    </Modal>
  );
}
