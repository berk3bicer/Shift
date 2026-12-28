"use client";

import { useState, type FormEvent } from "react";
import { addPayItem, ApiClientError } from "@/lib/api-client";
import { addDaysIso, todayIso } from "@/lib/date";
import { shiftMonth } from "@/lib/hours";
import { monthName, parseMoney } from "@/lib/pay";
import { PAY_KIND } from "@/lib/status";
import { PayKind } from "@/lib/types";
import { Alert, Button, Field, Input, Modal, ModalBody, ModalFooter, SegmentedControl, Select, Textarea } from "@/components/ui";
import PartsFields from "./PartsFields";

// Sahibin elle yazdığı kalem: avans, kesinti ya da ek ödeme.
export default function PayItemModal({
  people,
  userId: preset,
  month,
  onClose,
  onSaved,
}: {
  people: { id: string; name: string }[];
  /** Pusuladan açıldıysa kişi bellidir. */
  userId?: string;
  month: string; // yyyy-MM
  onClose: () => void;
  onSaved: (text: string) => void;
}) {
  const today = todayIso();
  const [userId, setUserId] = useState(preset ?? "");
  const [kind, setKind] = useState<number>(PayKind.Advance);
  const [amountText, setAmount] = useState("");
  const [givenOn, setGivenOn] = useState(today);
  const [payMonth, setPayMonth] = useState(month);
  const [parts, setParts] = useState(1);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const amount = parseMoney(amountText);
  // Hesap ayı, işlem gününden en çok bir ay önce ya da on iki ay sonra (sunucu kuralı).
  const given = (givenOn || today).slice(0, 7);
  const months = Array.from({ length: 14 }, (_, i) => shiftMonth(given, i - 1));
  const chosenMonth = months.includes(payMonth) ? payMonth : given;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (saving) return;
    if (!userId) return setError("Kişiyi seç.");
    if (amount === null) return setError("Tutarı sıfırdan büyük, en çok 1.000.000 TL olarak yaz.");
    if (!givenOn) return setError("Veriliş gününü seç.");
    if (kind === PayKind.Deduction && !note.trim()) return setError("Kesintinin nedenini yaz.");
    setSaving(true);
    setError(null);
    try {
      await addPayItem({
        userId,
        kind,
        amount,
        givenOn,
        month: `${chosenMonth}-01`,
        parts: kind === PayKind.Advance ? parts : 1,
        note: note.trim() || null,
      });
      onSaved(`${PAY_KIND[kind]} eklendi.`);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Kalem eklenemedi.");
      setSaving(false);
    }
  }

  return (
    <Modal title="Kalem ekle" onClose={onClose} dismissible={!saving}>
      <form onSubmit={submit} noValidate>
        <ModalBody>
          {error && <Alert tone="danger">{error}</Alert>}
          {!preset && (
            <Field label="Kişi" htmlFor="pay-user">
              <Select id="pay-user" value={userId} onChange={(e) => setUserId(e.target.value)}>
                <option value="">Kişi seç</option>
                {people.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </Select>
            </Field>
          )}
          <SegmentedControl<number>
            label="Kalem türü"
            className="w-full [&>button]:grow"
            value={kind}
            onChange={setKind}
            options={[PayKind.Advance, PayKind.Deduction, PayKind.Bonus].map((k) => ({ value: k, label: PAY_KIND[k] }))}
          />
          <div className="grid grid-cols-2 gap-3 max-[359px]:grid-cols-1">
            <Field label="Tutar (TL)" htmlFor="pay-amount">
              <Input id="pay-amount" inputMode="decimal" autoComplete="off" className="text-right tabular-nums" value={amountText} onChange={(e) => setAmount(e.target.value)} />
            </Field>
            <Field label="Veriliş günü" htmlFor="pay-given">
              <Input id="pay-given" type="date" min={addDaysIso(today, -365)} max={today} value={givenOn} onChange={(e) => setGivenOn(e.target.value)} />
            </Field>
          </div>
          <Field label="Hangi ayın hesabına" htmlFor="pay-month">
            <Select id="pay-month" value={chosenMonth} onChange={(e) => setPayMonth(e.target.value)}>
              {months.map((m) => (
                <option key={m} value={m}>{monthName(m, "")}</option>
              ))}
            </Select>
          </Field>
          {kind === PayKind.Advance && <PartsFields id="pay-parts" amount={amount} month={chosenMonth} parts={parts} onChange={setParts} />}
          {kind === PayKind.Deduction && (
            <Alert tone="info">
              Ceza kesintisi yalnız sözleşmede yazan sebeple yapılabilir, ayda iki günlük ücreti geçemez ve işletmede kalmaz,
              bakanlığın hesabına yatırılır (İş Kanunu md. 38). Personele nedeni bildirilir.
            </Alert>
          )}
          <Field label={kind === PayKind.Deduction ? "Nedeni" : "Not"} htmlFor="pay-note" optional={kind !== PayKind.Deduction}>
            <Textarea id="pay-note" rows={2} maxLength={200} required={kind === PayKind.Deduction} value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
        </ModalBody>
        <ModalFooter>
          <Button type="button" variant="secondary" onClick={onClose} disabled={saving}>Vazgeç</Button>
          <Button type="submit" loading={saving}>Kalemi ekle</Button>
        </ModalFooter>
      </form>
    </Modal>
  );
}
